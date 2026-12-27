"""Small CPU-only single-pet head proposal network. No downloaded backbone."""
import argparse
import json
import math
import sys
import time
import zipfile
from pathlib import Path

import cv2
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "dist" / "pet-head-dev"
SIZE = 160
CELLS = SIZE // 8
SEED = 317
DEVICE = torch.device("cpu")


def conv(inp, out, step=1, k=3):
    return nn.Sequential(nn.Conv2d(inp, out, k, step, k//2, bias=False),
                         nn.BatchNorm2d(out), nn.SiLU())


class Residual(nn.Module):
    def __init__(self, width):
        super().__init__()
        self.stack = nn.Sequential(conv(width, width),
                                   nn.Conv2d(width, width, 3, 1, 1, bias=False),
                                   nn.BatchNorm2d(width))

    def forward(self, x):
        return F.silu(x + self.stack(x))


class HeadNet(nn.Module):
    """Return 20x20 centre logits, sub-cell coordinates, log box size and dog logit."""
    def __init__(self):
        super().__init__()
        self.fine = nn.Sequential(conv(3, 12, 2), conv(12, 20, 2), conv(20, 32, 2),
                                  Residual(32))
        self.mid = nn.Sequential(conv(32, 52, 2), Residual(52), Residual(52))
        self.global_view = nn.Sequential(conv(52, 80, 2), Residual(80), conv(80, 52, 1, 1))
        self.up = conv(52, 32)
        self.readout = nn.Sequential(conv(32, 44), conv(44, 32), nn.Conv2d(32, 6, 1))

    def forward(self, x):
        fine = self.fine(x)
        mid = self.mid(fine)
        mid = self.up(mid + F.interpolate(self.global_view(mid), scale_factor=2))
        return self.readout(fine + F.interpolate(mid, scale_factor=2))


def batch(images, labels, ids, rng=None):
    y = labels[ids].copy()
    pixels = images[ids]
    if rng is not None:
        # Geometry is sampled before loss targets. Restrict translation to keep
        # the centre in frame and avoid cropping away most of the target.
        for i in range(len(ids)):
            cx, cy, w, h, _ = y[i]
            scale = min(rng.uniform(.71, 1.43), 1.015 / max(w, h))
            angle = rng.uniform(-13, 13)
            dx, dy = rng.uniform(-.135, .135, 2)
            target = np.clip([.5 + scale*(cx-.5)+dx, .5 + scale*(cy-.5)+dy],
                             [.45*scale*w, .45*scale*h],
                             [1-.45*scale*w, 1-.45*scale*h])
            a = cv2.getRotationMatrix2D((float(cx*SIZE), float(cy*SIZE)), angle, scale)
            a[:, 2] += (target - [cx, cy])*SIZE
            shade = int(rng.integers(65, 200))
            pixels[i] = cv2.warpAffine(pixels[i], a, (SIZE, SIZE), borderValue=(shade,)*3)
            y[i, :2] = target
            y[i, 2:4] *= scale
            if rng.random() < .5:
                pixels[i] = pixels[i, :, ::-1].copy()
                y[i, 0] = 1-y[i, 0]
    x = torch.from_numpy(pixels).float().sub_(127.5).div_(127.5)
    if rng is not None:
        x.mul_(torch.empty(len(ids), 1, 1, 1).uniform_(.68, 1.3))
        x.add_(torch.empty(len(ids), 1, 1, 1).uniform_(-.23, .23))
        x.add_(torch.empty(len(ids), 1, 1, 3).uniform_(-.10, .10)).clamp_(-1, 1)
    return x.permute(0, 3, 1, 2).to(DEVICE), torch.from_numpy(y).to(DEVICE)


grid_y, grid_x = torch.meshgrid(torch.arange(CELLS)+.5, torch.arange(CELLS)+.5, indexing="ij")
grid = torch.stack((grid_x, grid_y)).to(DEVICE)


def objective(raw, labels):
    targets = labels[:, :, None, None]
    size = targets[:, 2:4]
    delta = targets[:, :2]*CELLS-grid
    radius = (.125*size*CELLS).clamp(.76, 2.1)
    gaussian = torch.exp(-.5*(delta/radius).square().sum(1))
    gaussian = gaussian / gaussian.amax((1, 2), keepdim=True)
    mass = gaussian.sum((1, 2), keepdim=True)
    logits = raw[:, 0]
    prob = logits.sigmoid()
    obj = (-gaussian*(1-prob).square()*F.logsigmoid(logits)
           - (1-gaussian).pow(4)*prob.square()*F.logsigmoid(-logits))
    xy = F.smooth_l1_loss(raw[:, 1:3], delta*.5, reduction="none", beta=.24).sum(1)
    wh = F.smooth_l1_loss(raw[:, 3:5], (size/.3).log().expand_as(delta),
                          reduction="none", beta=.2).sum(1)
    animal = F.binary_cross_entropy_with_logits(raw[:, 5], targets[:, 4].expand_as(logits),
                                               reduction="none")
    return ((obj + gaussian*(.42*xy + 1.9*wh + .36*animal)) / mass).sum((1, 2)).mean()


def decode(raw):
    m = raw[:, 0].flatten(1).argmax(1)
    p = raw.flatten(2)[torch.arange(len(m)), :, m]
    center = (grid.flatten(1)[:, m].T + 2*p[:, 1:3])/CELLS
    size = p[:, 3:5].clamp(-4, 1.4).exp()*.3
    return torch.cat((center, size, p[:, 5:6].sigmoid(), p[:, :1].sigmoid()), dim=1)


@torch.no_grad()
def evaluate(model, images, labels, ids):
    model.eval()
    batches = []
    for start in range(0, len(ids), 16):
        x, y = batch(images, labels, ids[start:start+16])
        p = decode(model(x))
        i = (torch.minimum(p[:, :2] + p[:, 2:4]*.5, y[:, :2] + y[:, 2:4]*.5)
             - torch.maximum(p[:, :2] - p[:, 2:4]*.5, y[:, :2] - y[:, 2:4]*.5))
        inter = i.clamp_min(0).prod(1)
        iou = inter / (p[:, 2:4].prod(1)+y[:, 2:4].prod(1)-inter)
        right = (p[:, 4] >= .5) == y[:, 4]
        batches.append(torch.stack([iou, right, p[:, 5], y[:, 4]], dim=1).cpu())
    data = torch.cat(batches)
    def summary(rows):
        return dict(n=len(rows), iou=round(rows[:, 0].mean().item(), 5),
                    at50=round((rows[:, 0]>=.5).float().mean().item(), 5),
                    species=round(rows[:, 1].mean().item(), 5))
    return dict(all=summary(data), cats=summary(data[data[:, 3]==0]),
                dogs=summary(data[data[:, 3]==1]),
                uncertain=summary(data[data[:, 2]<.46]) if (data[:, 2]<.46).any() else None)


def mmap_images(file):
    # np.savez stores the tensor uncompressed. Map just that member instead
    # of committing another 282 MB to the system page file on Windows.
    with zipfile.ZipFile(file) as archive, file.open('rb') as src:
        record = archive.getinfo('inputs.npy')
        assert record.compress_type == zipfile.ZIP_STORED
        src.seek(record.header_offset + 26)
        name_length = int.from_bytes(src.read(2), 'little')
        extra_length = int.from_bytes(src.read(2), 'little')
        src.seek(name_length + extra_length, 1)
        assert np.lib.format.read_magic(src) == (1, 0)
        shape, fortran, dtype = np.lib.format.read_array_header_1_0(src)
        assert not fortran and shape[1:] == (SIZE, SIZE, 3) and dtype == np.uint8
        return np.memmap(file, mode='r', dtype=dtype, shape=shape, offset=src.tell())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--epochs", type=int, default=60)
    parser.add_argument("--threads", type=int, default=3)
    parser.add_argument("--batch", type=int, default=32)
    parser.add_argument("--name", default="v1", choices=("v1", "v2"))
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--warm-start", action="store_true")
    parser.add_argument("--stop-after", type=int)
    parser.add_argument("--export", action="store_true")
    parser.add_argument("--test", action="store_true")
    args = parser.parse_args()
    cv2.setNumThreads(1)
    torch.set_num_threads(args.threads)
    torch.set_num_interop_threads(1)
    torch.manual_seed(SEED)
    rng = np.random.default_rng(SEED)
    model = HeadNet().to(DEVICE, memory_format=torch.channels_last)
    out = CACHE / args.name
    out.mkdir(exist_ok=True)
    checkpoint = out / "best.pt"
    print(torch.__version__, "parameters", sum(p.numel() for p in model.parameters()))
    if args.export or args.test:
        best = torch.load(checkpoint, map_location="cpu", weights_only=True)
        model.load_state_dict(best["state"])
        model.eval()
        print("selected on development split", best["metrics"])
        if args.export:
            # The application itself never loads PyTorch or a Python process.
            sys.path.insert(0, str(CACHE / "export-libs"))
            import onnx
            path = out / "pet-head.onnx"
            torch.onnx.export(model, torch.zeros(1, 3, SIZE, SIZE), path,
                              input_names=["rgb"], output_names=["proposals"],
                              opset_version=17, do_constant_folding=True, dynamo=False)
            onnx.checker.check_model(str(path))
            print(path.name, path.stat().st_size)
            if not args.test:
                return
    images = mmap_images(CACHE / "boxes.npz")
    with np.load(CACHE / "boxes.npz") as data:
        labels, parts = data["labels"], data["splits"]
    train, dev, test = [np.nonzero(parts == i)[0] for i in range(3)]
    if args.test:
        report = dict(training=len(train), validation=len(dev), selected=best["metrics"],
                      test=evaluate(model, images, labels, test))
        (out / "test.json").write_text(json.dumps(report, indent=2), encoding="utf8")
        print(report)
        return
    if checkpoint.exists() and not args.resume:
        raise SystemExit("Existing experiment, choose a new output name")
    if args.warm_start and not args.resume:
        initial = torch.load(CACHE / "v1/best.pt", weights_only=True, map_location="cpu")
        model.load_state_dict(initial["state"])
        print("warm start", initial["metrics"])
    optimizer = torch.optim.AdamW(model.parameters(), lr=.002, weight_decay=.006)
    schedule = torch.optim.lr_scheduler.OneCycleLR(
        optimizer, max_lr=.0019 if args.warm_start else .003, steps_per_epoch=math.ceil(len(train)/args.batch),
        epochs=args.epochs, pct_start=.09, cycle_momentum=False, final_div_factor=5)
    best, start_epoch = -1, 1
    latest = out / "latest.pt"
    if args.resume:
        saved = torch.load(latest, weights_only=True, map_location="cpu")
        model.load_state_dict(saved["state"])
        optimizer.load_state_dict(saved["optimizer"])
        schedule.load_state_dict(saved["schedule"])
        torch.set_rng_state(saved["rng"])
        rng.bit_generator.state = saved["numpy"]
        best, start_epoch = saved["best"], saved["epoch"]+1
        print("resuming", start_epoch, best)
        del saved
    for epoch in range(start_epoch, args.epochs + 1):
        start = time.perf_counter()
        model.train()
        order = rng.permutation(train)
        losses = []
        for i in range(0, len(order), args.batch):
            ids = order[i:i+args.batch]
            x, y = batch(images, labels, ids, rng)
            optimizer.zero_grad(set_to_none=True)
            loss = objective(model(x), y)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 3.0, error_if_nonfinite=True)
            optimizer.step()
            schedule.step()
            losses.append(float(loss.detach()))
            if epoch == 1 and i % (args.batch * 20) == 0:
                print("first epoch", i, "loss", round(losses[-1], 3), "seconds", round(time.perf_counter()-start, 2), flush=True)
        val = evaluate(model, images, labels, dev)
        stats = dict(epoch=epoch, loss=round(sum(losses)/len(losses), 4),
                     seconds=round(time.perf_counter()-start, 2), **val["all"])
        improved = stats["iou"] > best
        if improved:
            best = stats["iou"]
            torch.save(dict(state=model.state_dict(), metrics=stats), out / "pending.pt")
            (out / "pending.pt").replace(checkpoint)
        torch.save(dict(state=model.state_dict(), optimizer=optimizer.state_dict(),
                        schedule=schedule.state_dict(), epoch=epoch, best=best,
                        rng=torch.get_rng_state(), numpy=rng.bit_generator.state), out / "next.pt")
        (out / "next.pt").replace(latest)
        with (out / "training.jsonl").open("a", encoding="utf8") as fp:
            fp.write(json.dumps(stats)+"\n")
        print("*" if improved else " ", stats, flush=True)
        if args.stop_after and epoch >= args.stop_after:
            break


if __name__ == "__main__":
    main()
