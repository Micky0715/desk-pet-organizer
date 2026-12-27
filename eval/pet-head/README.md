# Offline cat and dog head proposals

TidyPet includes a small model, trained from random weights. Running the app requires neither Python nor the dataset. The model is used only when importing a photo or recovering an editable project. It estimates the location of one head and a possible body type. Segmentation is a separate operation performed by [U²-NetP](../../models/u2netp/NOTICE.txt).

## Inputs and license

The [Oxford-IIIT Pet Dataset](https://www.robots.ox.ac.uk/~vgg/data/pets/) by Omkar M. Parkhi, Andrea Vedaldi, Andrew Zisserman and C. V. Jawahar accompanies *Cats and Dogs*, CVPR 2012. Its authors specify [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) and retain the original photographers’ rights. See the [attribution and changes for the distributed weights](../../models/pet-head/NOTICE.txt). The archives, training photographs, tensor cache, optimizer and training checkpoints stay in the ignored `dist/pet-head-dev` directory. Demonstrations use [separately credited photos](../../docs/v0.7.0/photo-credits.md).

## Reproduce an experiment

Use a clean checkout with local Node dependencies from `npm ci`. The recorded experiment used Python with PyTorch 2.9.0 CPU, OpenCV, NumPy and ONNX 1.20.1. Set aside about 1.2 GiB of temporary storage plus dependency space. Run from the repository root. The first command requests the two Oxford archives from the authors’ server and checks the SHA-256 digests in `prepare.py`. Omit `--download` when those files are already present.

```powershell
python -B eval/pet-head/prepare.py --download
$env:OMP_NUM_THREADS="3"
$env:MKL_NUM_THREADS="3"
$env:OPENBLAS_NUM_THREADS="1"
$env:DNNL_PRIMITIVE_CACHE_CAPACITY="32"
python -B -u eval/pet-head/train.py --name v1 --epochs 60 --batch 32 --stop-after 6
python -B -u eval/pet-head/train.py --name v2 --warm-start --epochs 48 --batch 16
python -B -u eval/pet-head/train.py --name v2 --export
node eval/pet-head/promote.js
```

The first run stopped during epoch 9 because of memory pressure. Its best saved checkpoint was epoch 6. The shorter command above recreates this starting point on the original 60-epoch schedule. The second run starts from those weights with a new optimizer and schedule. Add `--resume` to the second command to resume an interrupted run at its last completed epoch using the same options. Hardware and library versions can affect results. Only load trusted local checkpoints.

A candidate can be installed into a working copy with `node eval/pet-head/promote.js --install`. This replaces the bundled weights and digest manifest, so use it only for a new build. Compare decoding strategies on the validation partition with `npm run eval:head`. Once model selection and decoding are frozen, run the following checks. For an existing bundled model, the last command only requires the prepared dataset cache, Python, NumPy and the Node dependencies.

```powershell
python -B -u eval/pet-head/train.py --name v2 --test
node eval/pet-head/verify.js --test
```

## Partition and scoring

Use the official training and validation list with one valid cat or dog XML object, without EXIF rotation since boxes use the original raster coordinates. A deterministic hash of `tidypet-v1/` plus the image identifier gives the split. The first eight hexadecimal digits modulo 10 assign buckets 0–7 to training, 8 to validation and 9 to the held-out set. This is an internal split of 3,670 annotated inputs, separate from the official breed test set. No breed recognition is performed.

The network takes 160 × 160 RGB, padded with gray at preserved aspect ratio. Targets include center confidence, offset, logarithmic width and height, and a species score on a 20 × 20 grid. The training script selects the best mean validation IoU. The ONNX checker uses the same prepared tensors, reports area overlap before cosmetic framing and compares local and reflected votes. A missing proposal counts as zero overlap and an incorrect species. The binary species score is thresholded at 0.5 for evaluation. The UI can abstain and choose a generic body in the 0.38–0.62 range.

Read the [measured outcomes and limitations](../../docs/v0.8.0/model.md). A successful detection does not guarantee clean fur, a complete face, or correct selection in group photos. Eye landmarks always come from user clicks.

## Real-world render check

Prepare the [Open Images cache](../pet-cutout/README.md). Run `node eval/pet-head/review-cases.js` after freezing the model and crop. It excludes all six showcase inputs by SHA-256, checks the remaining 76 files, then runs the actual CPU models and renderer with the default body choice, default scarf and no expression layer. The seven contact sheets under `dist/v0.8.0-checks/head-review` stay local. The numeric record contains case numbers and crop coordinates. The Open Images masks cover the whole animal. Do not derive a head IoU from them or use these images to tune the crop. See the [visual audit](../../docs/v0.8.0/field-check.md).
