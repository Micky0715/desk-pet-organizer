"""Inspect render.py's timed GIF against its lossless RGB master, including the seam."""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from verify_video import digest, maps


def check(gif, plan, mapping, master):
    """Compare composited frames. GIF encoders may combine identical frames."""
    shots = maps(plan, mapping)
    fps, n = plan["fps"], plan["frames"]
    size = plan["width"], plan["height"]
    if fps < 1 or fps > 50 or 100 % fps:
        raise ValueError("Use a GIF rate with whole centisecond frame times, e.g. 20 fps")
    period = 1000 // fps
    changes, errors, delays = [], [], []
    first = last = None
    video = cv2.VideoCapture(str(master))
    try:
        if not video.isOpened() or abs(video.get(cv2.CAP_PROP_FPS)-fps) > .01:
            raise ValueError("Missing master or wrong frame rate")
        with Image.open(gif) as image:
            if image.format != "GIF" or image.size != size or not image.is_animated or image.info.get("loop") != 0:
                raise ValueError("Check GIF size and infinite loop setting")
            for i in range(image.n_frames):
                image.seek(i)
                delay = image.info.get("duration", 0)
                if delay < period or delay % period:
                    raise ValueError(f"Unexpected delay at frame {i}")
                delays.append(delay)
                rgb = image.convert("RGBA")
                if rgb.getextrema()[3][0] < 255:
                    raise ValueError(f"Unexpected transparent pixels at {i}")
                frame = cv2.cvtColor(np.asarray(rgb), cv2.COLOR_RGBA2BGR)
                if frame.std() < 5 or not 5 < frame.mean() < 253:
                    raise ValueError(f"Blank candidate at {i}")
                if first is None:
                    first = frame
                else:
                    changes.append(float(cv2.absdiff(frame, last).mean()))
                last = frame
                for _ in range(delay // period):
                    ok, original = video.read()
                    if not ok or original.shape != frame.shape:
                        raise ValueError(f"Master mismatch at {i}")
                    errors.append(float(cv2.absdiff(frame, original).mean()))
        if len(errors) != n or video.read()[0]:
            raise ValueError("Master, loop and plan durations must agree")
    finally:
        video.release()
    return {
        "file": gif.name, "bytes": gif.stat().st_size, "sha256": digest(gif),
        "width": size[0], "height": size[1], "seconds": sum(delays)/1000,
        "frames": len(delays), "master_frames": n, "maxHold": max(delays),
        "turn": round(float(cv2.absdiff(first, last).mean()), 3),
        "peak": round(max(changes), 3),
        "palette_mae": round(float(np.mean(errors)), 3),
        "worst_frame_mae": round(max(errors), 3), "worst_frame": int(np.argmax(errors)),
        "shots": shots,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("gif", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    clip = args.gif
    data, timing = [json.loads(clip.with_suffix(s).read_text("utf8"))
                    for s in (".json", ".frames.json")]
    report = check(clip, data, timing, clip.with_suffix(".mkv"))
    rendered = json.dumps(report, ensure_ascii=False, indent=2)
    if args.output:
        args.output.write_text(rendered+"\n", encoding="utf8")
    print(rendered)
