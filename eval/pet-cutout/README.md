# Reproducing the local foreground benchmark

The six credited examples in this repository work offline with `npm run test:photos`. The evaluation corpus is opt-in and separate. No part of the app launches Python or downloads a model.

## Inputs

- [manifest.jsonl](manifest.jsonl) freezes 82 Open Images validation photos and all corresponding annotated cat and dog masks. Use the original page, photographer, title and CC BY 2.0 link in each row. Label masks are covered separately by [Open Images CC BY 4.0](https://storage.googleapis.com/openimages/web/download_v7.html). Keep SHA checks enabled. Only the 70 test records contribute to the independent score. The other 12 are for development.
- [supplement.json](supplement.json) has 8 unlabelled pet photos. [edge-cases.json](edge-cases.json) has 4 more, including an already transparent cat, and a landscape control. Creator, page, license, source URL and expected size and SHA-1 are recorded per file. CC BY-SA adaptations must retain the specified terms and attribution. Do not copy these cached originals, derived images or displays to the project’s public media.
- Case 126 is an in-memory degraded copy of the credited kitten, not another source. Synthetic decoder fixtures are unit tests only.

## Windows PowerShell

Use Node 24+, the dependencies from `npm ci`, and Python 3.10+ standard library for the two download commands only. The first command requests about 120 MB from Google, Amazon S3 and the linked Flickr license pages. The second fetches around 40 MB directly from Wikimedia Commons. Neither command sends a local photo. If upstream license pages change, a full rerun may be blocked. Do not substitute other images.

```powershell
python -X utf8 eval/pet-cutout/prepare.py --download
python -X utf8 eval/pet-cutout/supplement.py --download --edge
node eval/pet-cutout/run-eval.js baseline
node eval/pet-cutout/run-eval.js u2netp --development
node eval/pet-cutout/run-eval.js u2netp
node eval/pet-cutout/review.js
node eval/pet-cutout/extra-eval.js
node eval/pet-cutout/edge-eval.js
node eval/pet-cutout/allocator-bench.js
npm run test:edge-photos
```

The review command pairs all 82 original, white, black and 132 px desktop views on 14 sheets in `comparisons/review`. It verifies the two reports use the same input set and creates `reports/review-form.csv` only if absent. Copy the blank form for each reviewer and keep scores outside version control. Read the [case notes](../../docs/v0.7.0/visual-notes.md) for observations made by the development AI. No human review scores have been collected.

Generated predictions, individual comparison sheets, unlabelled case boards and metrics remain under ignored directories next to this file. Running `node eval/pet-cutout/boards.js` explicitly refreshes credited examples, comparison pages, measured results and benchmark text in the working tree. See the [protocol](../../docs/v0.7.0/vision-evaluation.md), [measurements](../../docs/v0.7.0/cutout-benchmark.md) and [attributions](../../docs/v0.7.0/photo-credits.md).
