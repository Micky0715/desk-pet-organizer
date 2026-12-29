<p align="center">
  <img src="docs/media/logo.png" width="72" alt="TidyPet">
</p>
<h1 align="center">TidyPet</h1>
<p align="center">
  <strong>Your pet’s face, tiny paws and a&nbsp;desktop&nbsp;to&nbsp;tidy.</strong><br>
  Make a companion from a photo or drawing. Preview its plan, watch it carry files and undo the whole batch.
</p>
<p align="center">
  <img alt="Windows 10 / 11 x64" width="147" src="docs/media/badges/windows.svg">
  <a href="LICENSE"><img alt="MIT License" width="114" src="docs/media/badges/license.svg"></a>
  <a href="https://github.com/Micky0715/desk-pet-organizer/releases/latest"><img alt="Latest release" width="113" src="docs/media/badges/release.svg"></a>
  <a href="https://github.com/Micky0715/desk-pet-organizer/releases"><img alt="Downloads" width="102" src="docs/media/badges/downloads.svg"></a>
</p>
<p align="center">
  <a href="https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-portable-x64.exe"><img src="docs/media/badges/get-windows.svg" width="284" alt="Download v0.8.0 for Windows"></a><br>
  <strong><a href="https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-portable-x64.exe">Portable v0.8.0</a></strong> · <a href="https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-windows-x64.zip">ZIP</a> · <a href="https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/SHA256SUMS.txt">SHA-256</a><br>
  English · <a href="README.zh-CN.md">简体中文</a> · <a href="#quick-start">Quick Start</a> · <a href="https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-demo.mp4">Product video</a>
</p>
<p align="center">
  <img src="docs/v0.8.0/release/hero.gif" width="960" alt="A kitten picks up a file on Windows, an imported photo becomes a companion, a sketch gets a coat of paint and the kitten pushes a cart into a folder.">
</p>

## Download

Windows 10 and 11 x64 · Simplified Chinese interface · Free and open source. No account, developer tools or model downloads required.

**[Portable EXE](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-portable-x64.exe)** · 131.4 MB · [SHA-256](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-portable-x64.exe.sha256)<br>
Recommended for a first try. Double-click the file and allow a minute or more on a slow drive.

**[Windows ZIP](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-windows-x64.zip)** · 194.6 MB · [SHA-256](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-windows-x64.zip.sha256)<br>
For daily use, extract everything once and open `TidyPet.exe`. Keep the folder intact.

**Unsigned build.** Windows may show a warning. [Check the download](docs/guide/quick-start.md) before opening it. Upgrading from v0.5.0? Exit the old app from the tray first and [read the upgrade notes](docs/v0.8.0/release/release-notes.md).

## Bring Your Own Pet

Drop a JPG or PNG into **大头萌宠**. TidyPet removes the background locally, suggests a head crop and samples the coat. Adjust the frame, add a scarf or switch to **全身贴纸** for a full-body sticker. Switch back any time in **形象库**.

![Four real pets, their automatic cutouts, the tiny bodies and the live Windows desktop](docs/v0.8.0/release/photos.png)

[Create and edit a pet](docs/guide/custom-pets.md) · [Motion study](docs/v0.8.0/motion.png) · [Compare proportions](docs/v0.8.0/ratios.png) · [Photo credits](docs/v0.7.0/photo-credits.md)

## Draw Your Own Pet

Choose **画一只**, close the outline and use **填充** to add color. Undo a stroke or erase an edge. A single transparent drawing is enough to start.

![Drawing and filling the cat in the Windows app](docs/v0.8.0/release/draw.gif)

## Watch Your Pet Get to Work

Choose **我的桌面** or **选择文件夹…**. Review the proposed files and destinations, change a folder or leave items unchecked. Confirm to move files. The default groups files under **桌宠整理**. In topic mode, review each group before creating folders.

![A real Windows trip with a cart of files](docs/v0.8.0/release/cart.gif)

Successful moves trigger the animation. Large batches show representative trips. **跳过动画** skips the visuals and lets file operations continue. Disable motion in **设置**. [How filing works](docs/guide/file-organization.md)

## Real Windows Demo

[Watch the Windows recording](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-windows-live.mp4) · [Product tour](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-demo.mp4) · [Footage and credits](docs/v0.8.0/release/media.md)

Recorded in an isolated Windows virtual machine with Explorer, a standard user and synthetic documents. Follow the portable app from photo import to opening the destination, quitting, restarting and undoing the batch.

## Before & After

![Explorer before filing and after the same batch](docs/v0.8.0/release/before-after.png)

On this Windows 11 test desktop, 34 of 35 loose files moved. We changed one destination and left one file in place. After undo, all 42 icons matched the original coordinates. [See the restored desktop](docs/v0.8.0/release/win11-restored.png) · [Check the measurements](docs/v0.8.0/release/windows-validation.md)

## Undo

Open **整理记录 → 恢复这批** after restarting TidyPet, or **恢复原样** on the result. Files and icon positions are checked separately. Changed files or name conflicts need review. Auto-arrange, new icons and display changes can prevent an exact layout match. Windows can move icons again at sign-in. [Recovery guide](docs/guide/recovery.md)

## Privacy

Photo processing, document checks and optional OCR run on your PC. Applying a photo saves its original bytes, possible location metadata, masks and edits under `%APPDATA%\TidyPet\photo-projects`. History can contain paths and short text excerpts. Keep separate backups.

## Quick Start

1. Choose **大头萌宠 → 先用小橘猫试试** and send it to your desktop.
2. Open **样例体验** and organize nine sample files. Six move and three need your input.
3. Pick a project for the quote, then undo the group. Once comfortable, try a folder of copies.

## FAQ

**Will it move existing folders?** It considers loose top-level files and skips shortcuts and system items. It can reposition desktop icons according to your layout choice.

**Can I hide the pet or stop the animation?** Adjust behavior in **设置**. Closing the panel keeps the pet in the tray. Use **退出** to quit.

**What if my pet is hard to recognize?** Check the crop, correct the mask and pick a body manually. The expression layer is opt-in. [Troubleshooting](docs/guide/troubleshooting.md)

## Technical Details

Electron, a native x64 Explorer helper and local ONNX Runtime on CPU. The file journal records destinations and supports restart recovery. [Windows tests](docs/v0.8.0/release/windows-validation.md) · [Release report](docs/v0.8.0/release/final-report.md)

## Model Benchmarks

U²-NetP handles segmentation. The 1.36 MB model suggests the pet head and body type. Revised inference improved correct body suggestions from 116 to 118 out of 148 single-pet images in one independent set. A non-pet image may still get a crop. [Evaluation and failure cases](docs/v0.8.0/release/model-review.md) · [Head detector](docs/v0.8.0/model.md) · [Cutout benchmark](docs/v0.7.0/cutout-benchmark.md)

## Development

On Windows x64 with Node 24 and Visual Studio C++ Build Tools, run `npm ci` then `npm start`. [Build and test](docs/guide/development.md) · [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md)

## Contributing

[Contribute](CONTRIBUTING.md) · [Report a security issue privately](SECURITY.md)

## License

Application code [MIT](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Head detector weights, CC BY-SA 4.0](models/pet-head/NOTICE.txt)
