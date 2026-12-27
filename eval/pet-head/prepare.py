"""Build a private tensor cache of Oxford-IIIT Pet head boxes. No photo is exported."""
import argparse
import hashlib
import tarfile
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "dist" / "pet-head-dev"
URL = "https://www.robots.ox.ac.uk/~vgg/data/pets/data/"
# First acquisition checked against torchvision.datasets.OxfordIIITPet.
CHECKS = {
    "images": "67195c5e1c01f1ab5f9b6a5d22b8c27a580d896ece458917e61d459337fa318d",
    "annotations": "52425fb6de5c424942b7626b428656fcbd798db970a937df61750c0f1d358e91",
}
SIDE = 160


def archive(kind, download):
    file = CACHE / (kind + ".tar.gz")
    if download and not file.exists():
        with urllib.request.urlopen(URL + file.name, timeout=90) as incoming, file.open("xb") as out:
            while block := incoming.read(1024 * 1024):
                out.write(block)
    digest = hashlib.sha256()
    with file.open("rb") as src:
        while block := src.read(1024 * 1024):
            digest.update(block)
    if digest.hexdigest() != CHECKS[kind]:
        raise SystemExit("Unexpected Oxford archive: " + kind)
    print(kind, digest.hexdigest(), flush=True)
    return file


def annotations(file):
    found, permitted = {}, set()
    with tarfile.open(file, "r|gz") as items:
        for entry in items:
            if entry.name == "annotations/trainval.txt":
                permitted.update(line.split()[0].decode() for line in items.extractfile(entry))
            elif (entry.isfile() and entry.name.startswith("annotations/xmls/")
                  and entry.name.endswith(".xml") and "/." not in entry.name):
                root = ET.fromstring(items.extractfile(entry).read())
                # Exclude multiple heads for a single-subject initializer.
                if len(root.findall("object")) != 1:
                    continue
                node = root.find("object")
                animal = node.findtext("name")
                if animal not in ("cat", "dog"):
                    continue
                bounds = [int(node.findtext("bndbox/" + key))
                          for key in ("xmin", "ymin", "xmax", "ymax")]
                found[Path(entry.name).stem] = (*bounds, int(animal == "dog"))
    return {key: value for key, value in found.items() if key in permitted}


def split(name):
    # A fixed partition, independent of the 0.7.0 segmentation test set.
    bucket = int(hashlib.sha256(("tidypet-v1/" + name).encode()).hexdigest()[:8], 16) % 10
    return 2 if bucket == 9 else 1 if bucket == 8 else 0


def build(download):
    CACHE.mkdir(parents=True, exist_ok=True)
    cv2.setNumThreads(1)
    boxes = annotations(archive("annotations", download))
    entries = []
    images = np.full((len(boxes), SIDE, SIDE, 3), 127, dtype=np.uint8)
    with tarfile.open(archive("images", download), "r|gz") as items:
        for entry in items:
            key = Path(entry.name).stem
            if not entry.isfile() or key not in boxes or entry.name != "images/" + key + ".jpg":
                continue
            image = cv2.imdecode(np.frombuffer(items.extractfile(entry).read(), np.uint8),
                                 cv2.IMREAD_COLOR | cv2.IMREAD_IGNORE_ORIENTATION)
            if image is None:
                continue
            h, w = image.shape[:2]
            x1, y1, x2, y2, dog = boxes.pop(key)
            if x2 > w + 1 or y2 > h + 1 or min(x2 - x1, y2 - y1) < 8:
                continue
            scale = SIDE / max(h, w)
            rw, rh = round(w * scale), round(h * scale)
            ox, oy = (SIDE - rw) // 2, (SIDE - rh) // 2
            row = len(entries)
            images[row, oy:oy + rh, ox:ox + rw] = cv2.resize(
                image, (rw, rh), interpolation=cv2.INTER_AREA)[:, :, ::-1]
            entries.append((key, split(key), [(ox + (x1 + x2) * .5 * rw/w) / SIDE,
                                             (oy + (y1 + y2) * .5 * rh/h) / SIDE,
                                             (x2-x1) * rw/w / SIDE, (y2-y1) * rh/h / SIDE, dog]))
            if len(entries) % 500 == 0:
                print("decoded", len(entries), flush=True)
    if len(entries) < 3000:
        raise SystemExit("Incomplete inputs, no cache written")
    keys, splits, labels = zip(*entries)
    if len(keys) != len(set(keys)):
        raise SystemExit("Duplicate input")
    np.savez(CACHE / "boxes.npz", inputs=images[:len(entries)], names=keys,
             splits=np.array(splits, np.uint8), labels=np.array(labels, np.float32))
    print("Single heads, train / dev / held-out", np.bincount(splits).tolist())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--download", action="store_true", help="Download ~811 MB to dist, locally")
    build(parser.parse_args().download)
