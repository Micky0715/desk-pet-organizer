"""Read draw-lab evidence, check the round trip and inspect original frames."""
import argparse
import base64
import hashlib
from io import BytesIO
import json
from pathlib import Path, PureWindowsPath
import re

import cv2
import numpy as np
from PIL import Image
from decode import read_display


def events(log):
    text = log.read_text("utf-8-sig")
    start = int(re.search(r"^(\d+) first frame", text, re.M)[1])
    return [(int(t) - start, msg) for t, msg in re.findall(r"^(\d+) (.+)$", text, re.M)]


def timeline(log):
    for t, msg in events(log):
        if msg.startswith(("MARK", "step ", "drag grip", "recorded", "FAIL", "board ", "stroke ")):
            print(f"{t:>7d}   {msg}")


def proof(log):
    data = events(log)
    assert data[-1][1].strip() == "PASS"
    groups = []
    for _, line in data:
        if line.startswith("step files:"):
            groups.append((line.split(":")[-1], {}))
        if not line.startswith("FILE "):
            continue
        state, listing = groups[-1]
        path, size, digest = line[len("FILE " + state + " "):].rsplit(" ", 2)
        f = PureWindowsPath(path)
        assert f.name not in listing and len(digest) == 64
        listing[f.name] = (int(size), digest)
        assert ("桌宠整理" in f.parts) == (state == "filed")
    assert [s for s, _ in groups] == ["original", "filed", "original"]
    assert len(groups[0][1]) == 5 and groups[0][1] == groups[1][1] == groups[2][1]
    assert sum(name.endswith(".pdf") and stat[0] >= 8*1024**2 for name, stat in groups[0][1].items()) == 1
    assert sum(name.endswith(".png") for name in groups[0][1]) == 4
    assert sum(msg.startswith("MARK delivery ") for _, msg in data) == 2
    moves = [msg for _, msg in data if msg.startswith(("step #moveYes", "step #restoreYes", "MARK delivery"))]
    assert len(moves) == 4 and moves[0] == "step #moveYes" and moves[2] == "step #restoreYes"
    return {name: {"size": size, "sha256": sha} for name, (size, sha) in groups[0][1].items()}


def artwork(project, portrait):
    data = json.loads(project.read_bytes())
    assert data["v"] == 1
    layers = []
    for key in ("paint", "ink"):
        meta, raw = data[key].split(",", 1)
        assert meta == "data:image/png;base64"
        im = Image.open(BytesIO(base64.b64decode(raw, validate=True)))
        assert im.size == (480, 480)
        layers.append(im.convert("RGBA"))
    img = Image.alpha_composite(*layers)
    pet = Image.open(portrait).convert("RGBA")
    assert pet.size == (400, 400) and pet.getchannel("A").getextrema() == (0, 255)

    def visible(im):
        return im.getchannel("A").point(lambda x: 255 if x > 16 else 0).getbbox()

    a, b = visible(img), visible(pet)
    assert a and b and abs(b[3] - 396) <= 2 and abs(b[0]+b[2]-400) <= 3
    # Compare in premultiplied space. Different resampling kernels differ by
    # a few edge pixels, especially around dots and hairlines.
    src = img.crop(a).convert("RGBa")
    dest = pet.crop(b).convert("RGBa")
    reference = src.resize(dest.size, Image.Resampling.LANCZOS)
    mae = np.abs(np.array(dest, np.float32) - np.array(reference, np.float32)).mean()
    assert mae < 12, f"Export no longer matches the actual brush strokes ({mae:.1f})"
    return dict(board_box=a, pet_box=b, mean_difference=round(float(mae), 3),
                project=hashlib.sha256(project.read_bytes()).hexdigest(),
                portrait=hashlib.sha256(portrait.read_bytes()).hexdigest())


def original_frames(source, times):
    """Exact samples, indexed by milliseconds. Keep each frame only until next yield."""
    targets = iter(sorted(times))
    target = next(targets, None)
    prev = None
    last = None
    for t, changed, frame in read_display(source):
        if target is None:
            break
        if last is not None and t >= target:
            while target is not None and t >= target:
                if t - target <= target - last:
                    yield target, t, frame
                else:
                    yield target, last, prev
                target = next(targets, None)
        if changed and target is not None:
            if prev is None:
                prev = frame.copy()
            else:
                np.copyto(prev, frame)
        last = t
    if target is not None:
        raise ValueError(f"Requested {target} ms after final sample {last}")


def sheet(source, output, times, cols, width, crop, single):
    if output.exists():
        raise FileExistsError(output)
    cells = []
    for wanted, tick, frame in original_frames(source, times):
        if crop:
            x, y, w, h = crop
            frame = frame[y:y + h, x:x + w]
        if single:
            assert len(times) == 1 and output.suffix == ".png"
            output.write_bytes(cv2.imencode(".png", frame[:, :, :3])[1].tobytes())
            print(output.name, "source", tick)
            return
        h, w = frame.shape[:2]
        rgb = cv2.resize(frame[:, :, :3], (width, round(width*h/w)), interpolation=cv2.INTER_AREA)
        for color, thickness in [(0, 3), (255, 1)]:
            cv2.putText(rgb, str(tick), (6, 19), 0, .51, (color,)*3, thickness, cv2.LINE_AA)
        cells.append(rgb)
    while len(cells) % cols:
        cells.append(np.full_like(cells[-1], 241))
    grid = np.vstack([np.hstack(cells[i:i+cols]) for i in range(0, len(cells), cols)])
    output.write_bytes(cv2.imencode(".jpg", grid, [cv2.IMWRITE_JPEG_QUALITY, 95])[1].tobytes())


def summary(log):
    text = log.read_text("utf8")
    mem = []
    for phase, procs, private, working, windows, handles in re.findall(
            r" MEM (\S+) tasks=(\d+) private=(\d+) working=(\d+) windows=(\d+) handles=(\d+)", text):
        mem.append(dict(stage=phase, tasks=int(procs), private=int(private), working=int(working),
                        windows=int(windows), handles=int(handles)))
    drag = []
    for values in re.findall(r"drag grip \{X=(-?\d+),Y=(-?\d+)\} -> \{X=(-?\d+),Y=(-?\d+)\} requested (-?\d+),(-?\d+)", text):
        x, y, x2, y2, dx, dy = map(int, values)
        drag.append([x2-x-dx, y2-y-dy])
    assert text.strip().endswith("PASS")
    return dict(memory=mem, drag_error_px=drag, launches=text.count(" MARK go "),
                landings=text.count(" MARK ready "), releases=text.count("PASS birth layer gone"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="DrawLab .txt, or original .tpv with --frames")
    parser.add_argument("--frames", type=int, nargs="+")
    parser.add_argument("--cols", type=int, default=4)
    parser.add_argument("--width", type=int, default=320)
    parser.add_argument("--crop", type=int, nargs=4)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--single", action="store_true", help="One full quality .png, no clock label")
    parser.add_argument("--audit", action="store_true", help="Full draw, confirm, move, undo take")
    opt = parser.parse_args()
    if opt.frames:
        sheet(opt.source, opt.output, opt.frames, opt.cols, opt.width, opt.crop, opt.single)
    elif opt.audit:
        info = summary(opt.source)
        info.update(files=proof(opt.source),
                    artwork=artwork(opt.source.with_suffix(".tdraw"), opt.source.with_suffix(".png")))
        print(json.dumps(info, ensure_ascii=False, indent=2))
    else:
        timeline(opt.source)
