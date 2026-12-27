# Third-party notices · 第三方许可声明

This inventory covers installed Windows x64 production dependencies in the npm lockfile. The app is licensed under [MIT](LICENSE). Each dependency retains its own license. The portable build includes a collected text file in `resources/third-party-licenses.txt`, plus Electron and Chromium notices.

本表列出 Windows x64 安装的生产依赖及包元数据声明。分发时保留各自的许可证。打包脚本会收集许可正文、PDF 附带的字体和编解码器声明。

| Package | Version | Declared license |
| --- | --- | --- |
| @koromix/koffi-win32-x64 | 3.5.1 | MIT |
| @napi-rs/canvas | 1.2.1 | MIT |
| @napi-rs/canvas-win32-x64-msvc | 1.2.1 | MIT |
| @tesseract.js-data/chi_sim | 1.0.0 | MIT |
| @tesseract.js-data/eng | 1.0.0 | MIT |
| adm-zip | 0.6.1 | MIT |
| bmp-js | 0.1.0 | MIT |
| core-util-is | 1.0.3 | MIT |
| define-data-property | 1.1.4 | MIT |
| define-properties | 1.2.1 | MIT |
| es-define-property | 1.0.1 | MIT |
| es-errors | 1.3.0 | MIT |
| escape-string-regexp | 4.0.0 | MIT |
| globalthis | 1.0.4 | MIT |
| gopd | 1.2.0 | MIT |
| has-property-descriptors | 1.0.2 | MIT |
| idb-keyval | 6.3.0 | Apache-2.0 |
| immediate | 3.0.6 | MIT |
| inherits | 2.0.4 | ISC |
| is-url | 1.2.4 | MIT |
| isarray | 1.0.0 | MIT |
| jszip | 3.10.2 | (MIT OR GPL-3.0-or-later) |
| koffi | 3.5.1 | MIT |
| lie | 3.3.0 | MIT |
| node-fetch | 2.7.0 | MIT |
| object-keys | 1.1.1 | MIT |
| onnxruntime-common | 1.31.1 | MIT |
| onnxruntime-node | 1.31.1 | MIT |
| global-agent | 4.1.11 | BSD-3-Clause |
| matcher | 4.0.0 | MIT |
| serialize-error | 8.1.0 | MIT |
| type-fest | 0.20.2 | (MIT OR CC0-1.0) |
| opencollective-postinstall | 2.0.3 | MIT |
| pako | 1.0.11 | (MIT AND Zlib) |
| pdfjs-dist | 6.5.438 | Apache-2.0 |
| process-nextick-args | 2.0.1 | MIT |
| readable-stream | 2.3.8 | MIT |
| regenerator-runtime | 0.13.11 | MIT |
| safe-buffer | 5.1.2 | MIT |
| semver | 7.8.6 | ISC |
| setimmediate | 1.0.5 | MIT |
| string_decoder | 1.1.1 | MIT |
| tesseract.js | 7.0.0 | Apache-2.0 |
| tesseract.js-core | 7.0.0 | Apache-2.0 |
| tr46 | 0.0.3 | MIT |
| util-deprecate | 1.0.2 | MIT |
| wasm-feature-detect | 1.10.1 | Apache-2.0 |
| webidl-conversions | 3.0.1 | BSD-2-Clause |
| whatwg-url | 5.0.0 | MIT |
| zlibjs | 0.3.1 | MIT |

- [TidyPet head detector](models/pet-head/NOTICE.txt) contains locally trained weights for single cat and dog portraits, distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Training used the [Oxford-IIIT Pet Dataset](https://www.robots.ox.ac.uk/~vgg/data/pets/) from O. M. Parkhi, A. Vedaldi, A. Zisserman and C. V. Jawahar. The training images are excluded.
- [U²-NetP](models/u2netp/NOTICE.txt) is an unmodified, bundled ONNX model. Its [Apache-2.0 license](models/u2netp/LICENSE.txt) and [rembg conversion project license](models/u2netp/LICENSE-rembg.txt) are included. ONNX Runtime 1.31.1 carries the [Microsoft MIT license](models/runtime/LICENSE.txt) and [third-party notices](models/runtime/ThirdPartyNotices.txt).
- [Photo credits](docs/v0.7.0/photo-credits.md) identify the original creators and changes. The example kitten by Austin Kirk is supplied under CC BY 2.0. This license applies to the photo independently of the MIT source license.
- Electron 45.4.1 uses MIT. See `LICENSE.electron.txt` and `LICENSES.chromium.html` in the unpacked distribution for the runtime and its components, including Skia and Leptonica.
- Microsoft Visual C++ x64 runtime files (msvcp140, msvcp140_1, msvcp140_atomic_wait, vcruntime140 and vcruntime140_1) are supplied unmodified alongside TidyPet.exe for offline inference. Copyright Microsoft Corporation. They are governed separately by the applicable [Microsoft redistribution terms](https://learn.microsoft.com/en-us/visualstudio/releases/2022/redistribution#visual-c-runtime-files). Redistributors need a licensed build environment. These libraries are not covered by the MIT license for TidyPet.
- JSZip is used under its MIT option. Pako includes its zlib port notice. The older tr46 package identifies MIT in its manifest. See [upstream attribution](https://github.com/jsdom/tr46/blob/main/LICENSE.md).
- The OCR package wrappers declare MIT. The [trained data](https://github.com/naptha/tessdata/blob/gh-pages/LICENSE) and [upstream Tesseract models](https://github.com/tesseract-ocr/tessdata/blob/main/LICENSE) carry Apache-2.0 terms. The [Skia license](https://skia.googlesource.com/skia/+/main/LICENSE) also applies to the graphics engine used by canvas.
- The Windows FFmpeg 4.1.0 and FFprobe 5.1.0 npm packages declare GPLv3 / GPL-3.0. They are local development tools for media export and verification. Neither executable is shipped in the app. Do not redistribute the development dependency tree as a portable release.
- Build tools, Markdown previews and CI actions are development-only. Run `node scripts/notices.js --write` after dependency updates, review the upstream terms and inspect the unpacked files before distribution. This inventory does not certify the licensing of all transitive native code.
