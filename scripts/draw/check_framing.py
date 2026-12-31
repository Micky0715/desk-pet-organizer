"""Check how a real, tracked DrawLab jump fits the exported camera.

Use the JSON frame map from render.py and a single take's *-trace.json
from review_births.py. This checks the measured outline only. Inspect
wisps, highlights, dust, cursor, file icons and missed contours visually.
"""
import argparse
import json
from pathlib import Path

from verify_video import maps


def labels(plan):
    from render import title
    for cue in plan.get("captions", ()):
        mode = plan["mode"]
        tile = title(cue["zh"], cue.get("en", ""), mode)
        if mode == "vertical":
            x, y = (1080-tile.width)//2-24, cue.get("y", 118)
        else:
            x, y = cue.get("x", 54), cue.get("y", 41)
        yield cue["start"], cue["end"], (x, y, x + tile.width, y + tile.height)
        if mode == "vertical" and cue.get("credit"):
            yield cue["start"], cue["end"], (116, 1500, 916, 1596)


def check(plan, mapping, trace, source):
    if "continuous" not in plan:
        raise ValueError("Identify the uninterrupted jump with continuous [start, end]")
    maps(plan, mapping)
    lo, hi = plan["continuous"]
    clip = mapping["edit"][lo:hi]
    if not clip or any(row[1] != source for row in clip):
        raise ValueError("Trace and cut do not refer to the same take")
    covered = [item for item in trace if clip[0][3] <= item["click"] and clip[-1][3] >= item["glass"]]
    if len(covered) != 1:
        raise ValueError("Select one complete launch, starting before its button press")
    birth = covered[0]
    pts = {item["t"]: item for item in birth["trace"]}
    tags = list(labels(plan))
    bad = []
    seen = []
    for n, _, _, t, (sx, sy, sw, sh), (vx, vy, vw, vh) in clip:
        if not min(pts) <= t <= max(pts):
            continue
        point = pts.get(t)
        if not point or "body" not in point or "check" in point:
            bad.append(dict(frame=n, sample_ms=t, reason="inspect outlines"))
            continue
        x, y, w, h = point["body"]
        gap = min(x - sx, y - sy, sx+sw - x-w, sy+sh - y-h)
        left, top = vx + (x-sx)*vw/sw, vy + (y-sy)*vh/sh
        right, bottom = left + w*vw/sw, top + h*vh/sh
        # Test the entire caption tile including its shadow, a conservative bound.
        overlap = any(a <= n < b and left < r and right > l and top < d and bottom > u
                      for a, b, (l, u, r, d) in tags)
        if gap < 0 or overlap:
            bad.append(dict(frame=n, sample_ms=t, reason="crop" if gap < 0 else "caption"))
        seen.append((t, gap, w*vw/sw, h*vh/sh))
    if not seen or seen[-1][0] - seen[0][0] < 1200:
        raise ValueError("Too little trace coverage to check this jump")
    return dict(source=source, label=birth["label"], frames=len(clip),
                checked=len(seen), first_ms=seen[0][0], last_ms=seen[-1][0],
                min_margin_source_px=round(min(row[1] for row in seen), 2),
                min_width_output_px=round(min(row[2] for row in seen)),
                min_height_output_px=round(min(row[3] for row in seen)), flags=bad)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("plan", type=Path)
    cli.add_argument("map", type=Path)
    cli.add_argument("trace", type=Path)
    cli.add_argument("--output", type=Path)
    args = cli.parse_args()
    data = [json.loads(p.read_text("utf8")) for p in (args.plan, args.map, args.trace)]
    result = check(*data, args.trace.name.removesuffix("-trace.json")+"-take.tpv")
    rendered = json.dumps(result, ensure_ascii=False, indent=2)
    print(rendered)
    if args.output:
        args.output.write_text(rendered+"\n", encoding="utf8")
    if result["flags"]:
        raise SystemExit(1)
