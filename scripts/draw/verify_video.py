"""Decode every delivered frame and check stream, cue and source-map contracts."""
import argparse
from fractions import Fraction
from hashlib import file_digest
import json
from pathlib import Path
import subprocess
import cv2
import numpy as np
from decode import ffmpeg
from foley import meter


def digest(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def media(path):
    args = [ffmpeg("ffprobe"), "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)]
    return json.loads(subprocess.check_output(args))


def fingerprint(path):
    args = [ffmpeg(), "-v", "error", "-xerror", "-nostdin", "-i", str(path),
            "-map", "0:v:0", "-c", "copy", "-an", "-f", "hash", "-hash", "sha256", "-"]
    return subprocess.check_output(args).decode().strip().split("=")[-1]


def decode_all(path, fps, count):
    # Tiny differences in H.264 blocks should not reset a still interval.
    # Unedited recordings naturally include stationary parts of the UI.
    args = [ffmpeg(), "-v", "error", "-xerror", "-nostdin", "-threads", "3", "-i", str(path),
            "-filter_threads", "2", "-vf", "scale=216:216:flags=area,format=gray",
            "-vsync", "0", "-f", "rawvideo", "-pix_fmt", "gray", "-an", "-"]
    samples = subprocess.check_output(args)
    frames = np.frombuffer(samples, np.uint8).reshape(-1,216,216)
    n = len(frames)
    if n != count:
        raise ValueError((n,count))
    levels = []
    still = []
    anchor = 0
    lo = 0
    for i, frame in enumerate(frames):
        levels.append((frame.mean(),frame.std()))
        if i and (cv2.absdiff(frames[anchor], frame) >= 8).sum() >= 9:
            if i - lo >= fps*.4:
                still.append([lo, i-1])
            anchor = lo = i
    if n-lo >= fps*.4:
        still.append([lo, n-1])
    empty = [i for i, (mean, std) in enumerate(levels) if mean < 5 or mean > 253 or std < 3]
    if empty:
        raise ValueError(f"Inspect blank candidates at {empty[:12]}")
    return {"decoded": n, "blank_candidates": len(empty),
            "still_candidates": still, "min_contrast": round(float(min(k[1] for k in levels)),1)}


def maps(plan, timing):
    edits = timing["edit"]
    assert len(edits) == plan["frames"] and timing["fps"] == plan["fps"]
    assert all(i == row[0] for i, row in enumerate(edits))
    items = []
    for shot in plan["shots"]:
        piece = edits[shot["start"]:shot["end"]]
        assert all(row[1] == shot["source"] for row in piece)
        wanted = np.array([r[2] for r in piece])
        clock = np.array([r[3] for r in piece])
        assert np.all(np.diff(clock) >= 0) and np.all(np.diff(wanted) >= 0)
        for _, _, _, _, (sx,sy,w,h), (x,y,dx,dy) in piece:
            assert min(sx,sy,x,y)>=0 and x+dx<=plan["width"] and y+dy<=plan["height"]
            assert min(w,h,dx,dy) > 0 and abs((w/h)/(dx/dy)-1) < .003
        items.append(dict(first=piece[0][0], last=piece[-1][0], source=shot["source"],
                          distinct=len(set(clock)), max_error_ms=round(float(max(abs(wanted-clock))),1)))
    if "continuous" in plan:
        first, last = plan["continuous"]
        scene = edits[first:last]
        assert len(scene) == last-first and len(set(row[1] for row in scene)) == 1
        steps = np.diff([row[2] for row in scene])
        assert np.allclose(steps,1000/plan["fps"],atol=.015), "Cut or speed change in the key shot"
        assert np.all(np.diff([row[3] for row in scene]) >= 0)
    return items


def verify(movie, plan, sound, timing=None):
    data = media(movie)
    video, = (x for x in data["streams"] if x["codec_type"] == "video")
    audio = [x for x in data["streams"] if x["codec_type"] == "audio"]
    rate = Fraction(video["avg_frame_rate"])
    assert video["codec_name"] == "h264" and video["pix_fmt"] == "yuv420p"
    assert int(video["width"]) == plan["width"] and int(video["height"]) == plan["height"]
    assert video.get("sample_aspect_ratio","1:1") in ("1:1","N/A")
    assert rate == plan["fps"]
    assert len(audio) == int(sound)
    sec = float(data["format"]["duration"])
    assert abs(sec-plan["frames"]/rate) < .055
    assert int(video["nb_frames"]) == plan["frames"]
    report = dict(file=movie.name, sha256=digest(movie), video_sha256=fingerprint(movie),
                  width=video["width"], height=video["height"], fps=int(rate), bytes=movie.stat().st_size,
                  seconds=sec, codec=video["codec_name"], format=video["pix_fmt"], sound=sound)
    if sound:
        assert audio[0]["codec_name"] == "aac" and audio[0]["channels"] == 2 and audio[0]["sample_rate"] == "48000"
        assert abs(float(audio[0]["duration"])-sec)<.06
        report["AAC"] = loudness = meter(movie)
        assert -16 <= loudness["i"] <= -14 and loudness["tp"] <= -1., loudness
    report.update(decode_all(movie,plan["fps"],plan["frames"]))
    if timing is not None:
        report["shots"] = maps(plan,timing)
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movie",type=Path)
    parser.add_argument("plan",type=Path)
    parser.add_argument("--map",type=Path)
    parser.add_argument("--sound",action="store_true")
    parser.add_argument("--output",type=Path)
    opts = parser.parse_args()
    details = json.loads(opts.plan.read_text("utf8"))
    mapping = json.loads(opts.map.read_text("utf8")) if opts.map else None
    result = verify(opts.movie,details,opts.sound,mapping)
    rendered = json.dumps(result,indent=2)
    print(rendered)
    if opts.output:
        opts.output.write_text(rendered,encoding="utf8")
