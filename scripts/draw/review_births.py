"""Inspect consecutive births of the five dark-outlined DrawLab characters.

This reports *observations in the real capture*, not a proof about unsampled
refreshes. Use the contact sheets and inspect suspicious samples at full size.
"""
import argparse
import json
from pathlib import Path
import re
import cv2
import numpy as np
from check_take import events
from decode import read_display

GEOMETRY = re.compile(r"(-?\d+),(-?\d+),(\d+)x(\d+) dpi=(\d+)")
MEM = re.compile(r"MEM (\S+) tasks=(\d+) private=(\d+) working=(\d+) windows=(\d+) handles=(\d+)")


def transitions(log):
    stream = events(log)
    assert stream[-1][1].strip() == "PASS", "Test driver did not finish"
    current = None
    memory = {}
    for t, line in stream:
        m = MEM.match(line)
        if m:
            memory[m[1]] = dict(zip(("tasks", "private", "working", "windows", "handles"), map(int, m.groups()[1:])))
        if line.startswith("MARK go "):
            assert current is None
            current = dict(label=line.split()[2], click=t)
        elif line.startswith("MARK flight "):
            current.update(glass=t, region=list(map(int, GEOMETRY.search(line).groups())))
        elif current and line.startswith("PASS birth layer gone"):
            current.update(gone=t)
        elif line.startswith("MARK ready "):
            label = line.split()[2]
            assert current["label"] == label
            current["ready"] = t
            current["grip"] = list(map(int, re.search(r"X=(-?\d+),Y=(-?\d+)", line).groups()))
            for key in ("before", "during", "after"):
                current[key] = memory[key+"-"+label]
            yield current
            current = None
    assert current is None


def follow(item, samples, sheet):
    sx, sy, w, h, dpi = item["region"]
    # Estimate a clock only for picking inspection frames. For final edit
    # cues use the observed pixel trajectory and button changes directly.
    origin = item["gone"] - 2070
    persistent = np.full((h, w), 255, dtype=np.uint8)
    for t, mask, _ in samples:
        if t < origin + 1790:
            persistent &= mask
    results = []
    r = round(dpi/12)
    kernel = np.ones((r, r), dtype=np.uint8)
    for t, mask, _ in samples:
        visible = mask & ~persistent
        # Ignore stationary toolbar marks and tiny text. Nearby strokes
        # count as one contour. Flag a second *spatially separate* subject.
        n, _, stats, _ = cv2.connectedComponentsWithStats(cv2.dilate(visible, kernel))
        parts = sorted(stats[1:n].tolist(), key=lambda a: -a[4])
        row = dict(t=t, ink=cv2.countNonZero(visible))
        if not parts or row["ink"] < 70 or parts[0][-1] < 400 or max(parts[0][2:4]) < 42:
            row["missing"] = True
        else:
            x, y, width, height, area = parts[0]
            row["body"] = [x+sx, y+sy, width, height]
            for u, v, du, dv, size in parts[1:]:
                if size < max(600, area*.22) or max(du, dv) < 54:
                    break
                if u+du < x-r or u > x+width+r or v+dv < y-r or v > y+height+r:
                    row.setdefault("check", []).append([u+sx, v+sy, du, dv])
        results.append(row)
    item["trace"] = results
    item["samples"] = len(samples)
    item["missing"] = sum("missing" in row for row in results)
    item["separated"] = sum("check" in row for row in results)
    times = [row["t"] for row in results]
    item["max_sample_gap_ms"] = max(np.diff(times)).item()
    poses = [-80, 345, 555, 750, 900, 1080, 1300, 1630, 1850, 2220]
    for dt in poses:
        t, _, thumb = min(samples, key=lambda sample: abs(sample[0]-origin-dt))
        pic = thumb.copy()
        cv2.putText(pic, f'{item["label"]}  {t}', (6, 17), 0, .43, (0, 0, 0), 3, cv2.LINE_AA)
        cv2.putText(pic, f'{item["label"]}  {t}', (6, 17), 0, .43, (255, 255, 255), 1, cv2.LINE_AA)
        sheet.append(pic)


def inspect(log, source, dest, thumb_width=328):
    timed = list(transitions(log))
    assert timed
    cards, frames = [], []
    i = 0
    for tick, _, desktop in read_display(source):
        if i == len(timed):
            break
        item = timed[i]
        if tick < item["glass"]-90:
            continue
        x, y, w, h, _ = item["region"]
        assert 0 <= x < x+w <= desktop.shape[1] and 0 <= y < y+h <= desktop.shape[0]
        src = desktop[y:y+h, x:x+w]
        # TidyPet brush #2f2622, BGRA desktop. Keep raw alpha arbitrary.
        mask = cv2.inRange(src, (31, 35, 44, 0), (37, 41, 50, 255))
        view = cv2.resize(src[:, :, :3], (thumb_width, round(thumb_width*h/w)), interpolation=cv2.INTER_AREA)
        frames.append((tick, mask, view))
        if tick >= item["gone"]+250:
            follow(item, frames, cards)
            i += 1
            frames.clear()
    assert i == len(timed), "End of take reached during an inspected transition"
    dest.mkdir(exist_ok=True, parents=True)
    (dest / (log.stem+"-trace.json")).write_text(json.dumps(timed, indent=1), encoding="utf-8")
    for index in range(0, len(cards), 10):
        group = cards[index:index+10]
        sheet = np.vstack([np.hstack(group[:5]), np.hstack(group[5:])])
        item = timed[index//10]
        name = f'{log.stem}-{1+index//10:02d}-{item["label"]}.jpg'
        assert cv2.imwrite(str(dest / name), sheet, [cv2.IMWRITE_JPEG_QUALITY, 94])
        print(name, *(f"{k}={item[k]}" for k in ("samples", "missing", "separated", "max_sample_gap_ms")))
    return timed


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("log", type=Path)
    parser.add_argument("source", type=Path, help="One uninterrupted .tpv recording per log")
    parser.add_argument("dest", type=Path)
    opts = parser.parse_args()
    cv2.setNumThreads(2)
    inspect(opts.log, opts.source, opts.dest)
