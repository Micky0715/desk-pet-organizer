"""Decode the isolated Windows display recorder. Never synthesize in-between images."""
import argparse
import gzip
import json
from pathlib import Path
import shutil
import struct
import subprocess
import numpy as np

ROOT = Path(__file__).resolve().parents[2]


def ffmpeg(name="ffmpeg"):
    tool = ROOT / "node_modules" / ("@" + name + "-installer") / "win32-x64" / (name + ".exe")
    return str(tool) if tool.is_file() else shutil.which(name) or name


def read_display(source):
    """Each sample is valid until the next yield. Copy explicitly if retaining it."""
    with gzip.open(source, "rb") as stream:
        magic, width, height, tw, th = struct.unpack("<5i", stream.read(20))
        if magic != 180909 or not (640 <= width <= 4096 and 480 <= height <= 2400 and tw == 64 and th == 16):
            raise ValueError("Bad desktop capture header")
        frame = np.zeros((height, width, 4), dtype=np.uint8)
        prev = -1
        while True:
            info = stream.read(8)
            if not info:
                return
            clock, size = struct.unpack("<ii", info)
            if clock < prev or not 0 <= size <= frame.nbytes + 65536:
                raise ValueError("Invalid time or frame size")
            chunk = memoryview(stream.read(size))
            if len(chunk) != size:
                raise ValueError("Truncated frame")
            cursor = 0
            while cursor < size:
                x, y = struct.unpack_from("<HH", chunk, cursor)
                cursor += 4
                if x >= width or y >= height or x % tw or y % th:
                    raise ValueError("Tile outside the display")
                w, h = min(width - x, tw), min(height - y, th)
                n = w * h * 4
                frame[y:y + h, x:x + w] = np.frombuffer(chunk, np.uint8, n, cursor).reshape(h, w, 4)
                cursor += n
            if prev < 0 and (clock or size < frame.nbytes):
                raise ValueError("Incomplete starting desktop")
            yield clock, size, frame
            prev = clock


def decode(source, dest, fps):
    # The .tpv file with its real, irregular timestamps remains the master.
    # Use the nearest acquired frame, no interpolation or optical flow.
    if dest.exists() or dest.with_suffix(".frames.json").exists():
        raise FileExistsError(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    proc = None
    stamps = []
    rendered = 0
    selected = []
    previous = None
    try:
        for t, size, frame in read_display(source):
            if proc is None:
                h, w = frame.shape[:2]
                args = [ffmpeg(), "-nostdin", "-hide_banner", "-loglevel", "error", "-n",
                        "-f", "rawvideo", "-pixel_format", "bgra", "-video_size", f"{w}x{h}",
                        "-framerate", str(fps), "-i", "-", "-an", "-map_metadata", "-1",
                        "-c:v", "libx264rgb", "-threads", "3", "-preset", "ultrafast",
                        "-qp", "0", "-g", str(fps * 2), "-pix_fmt", "bgr0", str(dest)]
                proc = subprocess.Popen(args, stdin=subprocess.PIPE)
            if previous is not None:
                while rendered * 2000 <= (t + stamps[-1][0]) * fps:
                    proc.stdin.write(previous)
                    selected.append(len(stamps) - 1)
                    rendered += 1
            if size:
                previous = frame.tobytes()
            stamps.append([t, size])
        if not stamps:
            raise ValueError("Empty take")
        while rendered * 1000 <= stamps[-1][0] * fps + 500:
            proc.stdin.write(previous)
            rendered += 1
            selected.append(len(stamps) - 1)
    finally:
        if proc:
            proc.stdin.close()
            if proc.wait():
                raise RuntimeError("Lossless intermediate encoder failed")
    changed = sum(bool(v) for _, v in stamps)
    report = dict(width=w, height=h, fps=fps, duration_ms=stamps[-1][0], changes=changed,
                  samples=stamps, input_index=selected)
    dest.with_suffix(".frames.json").write_text(json.dumps(report), encoding="utf8")
    print(dest.name, f"{w}x{h}", len(stamps), "samples", changed, "changed",
          rendered, "frames", stamps[-1][0], "ms")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("dest", type=Path, help="New lossless .mkv file")
    parser.add_argument("--fps", type=int, choices=(30, 60), default=30)
    opts = parser.parse_args()
    decode(opts.source, opts.dest, opts.fps)
