<h1 align="center">TidyPet</h1>

<p align="center">
  <strong>Draw it. Snap it. Bring it to life.</strong><br>
  Turn your doodle or a pet photo into a little companion that helps tidy your files.
</p>

<p align="center">
  <a href="https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-portable-x64.exe"><img src="docs/media/badges/get-windows.svg" width="264" alt="Download for Windows · v0.8.0"></a><br>
  <strong><a href="https://github.com/Micky0715/desk-pet-organizer/raw/refs/heads/main/docs/v0.9.0/media/demo.mp4">Watch demo · 40s</a></strong> · <a href="#quick-start">Quick start</a> · English · <a href="README.zh-CN.md">简体中文</a><br>
  Windows 10 / 11 x64 · Stable v0.8.0 · The jump below is in the v0.9.0 source preview.
</p>

<p align="center">
  <a href="https://github.com/Micky0715/desk-pet-organizer/raw/refs/heads/main/docs/v0.9.0/media/demo.mp4"><img src="docs/v0.9.0/media/hero-draw.gif" width="960" alt="A mouse draws the last two legs. A lopsided cat jumps out of the editor onto Windows and carries a PDF."></a>
</p>

## Draw your own pet

Choose **画一只**, close an outline and fill it with color. In v0.9.0, press **让它活过来**. The ink squashes, jumps over the window edge and bounces on the desktop. Click or drag it. Save a draft with **保存画稿** and come back through **形象库 → 继续画**.

<p align="center">
  <img src="docs/v0.9.0/media/draw-cat.gif" width="32%" alt="Uneven ears">
  <img src="docs/v0.9.0/media/draw-riceball.gif" width="32%" alt="A blushing rice ball">
  <img src="docs/v0.9.0/media/draw-monster.gif" width="32%" alt="A three-eyed monster">
</p>

[Drawing and photo tools](docs/guide/custom-pets.md) · [How the jump works](docs/v0.9.0/draw-to-life-design.md)

## Turn your real pet into a desktop companion

Drop a JPG or PNG into **大头萌宠**. Keep the real face, adjust the suggested crop and add a scarf. Switch to **全身贴纸** for a moving cutout. Both use local processing. Only one pet is active at a time.

<p align="center">
  <img src="docs/v0.9.0/media/photo-pet.gif" width="840" alt="One kitten from the original photo through local cutout, scarf and desktop">
</p>

[Photo credits](docs/v0.7.0/photo-credits.md) · [Four pet examples](docs/v0.8.0/release/photos.png) · [Model tests and limitations](docs/v0.8.0/release/model-review.md)

## Let your pet help tidy your desktop

Choose **我的桌面** or **选择文件夹…**. Check the proposed files, change a destination or uncheck an item. Confirm to move files. By default they go into **桌宠整理**. Topic mode lets you approve groups before creating folders.

<p align="center">
  <img src="docs/v0.9.0/media/file-carry.gif" width="840" alt="Preview and confirmation, a heavy PDF, a cart of pictures, then undo on a real Windows test desktop">
</p>

The animation replays successful moves. A large batch may show just a few trips. **跳过动画** skips playback. Use **恢复原样** to undo, or **整理记录 → 恢复这批** after a restart. [Filing guide](docs/guide/file-organization.md) · [Recovery](docs/guide/recovery.md)

## What would you draw?

<p align="center">
  <img src="docs/v0.9.0/media/cat.png" width="17%" alt="Cat">
  <img src="docs/v0.9.0/media/riceball.png" width="17%" alt="Rice ball">
  <img src="docs/v0.9.0/media/monster.png" width="17%" alt="Monster">
  <img src="docs/v0.9.0/media/stick.png" width="17%" alt="Stick figure">
  <img src="docs/v0.9.0/media/potato.png" width="17%" alt="Potato">
</p>

Five drawings made with the in-app brush. Share your original pet in [Issues](https://github.com/Micky0715/desk-pet-organizer/issues). Crop out private details first.

## Download

**v0.8.0** · Windows 10 / 11 x64 · Simplified Chinese interface. Free and open source. No account, API key or separate model download.

* **[Portable EXE](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-portable-x64.exe)** · 131.4 MB · [SHA-256](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-portable-x64.exe.sha256)<br>
  Double-click to try it. Extraction on a slow drive can take over a minute.
* **[Windows ZIP](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-windows-x64.zip)** · 194.6 MB · [SHA-256](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-windows-x64.zip.sha256)<br>
  For daily use, extract the entire archive and run `TidyPet.exe`. Keep the other files alongside it.

**Unsigned.** Windows may show a warning. Check the source and hash before opening. Exit the previous app from the tray before upgrading. [Checksums](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/SHA256SUMS.txt) · [Verify a download](docs/guide/quick-start.md) · [Latest release](https://github.com/Micky0715/desk-pet-organizer/releases/latest)

## Quick start

1. Start with **画一只** for a sketch or **大头萌宠 → 先用小橘猫试试** for a photo. You can switch from **更换形象** on the dashboard.
2. Open **样例体验**. Try the nine disposable files. Six have clear destinations and three need a decision.
3. Choose a project for the quote. Restore the batch. Try a folder of copies next.

## Privacy and safety

* Photo cutout, document checks and optional OCR run locally. Applied photo projects keep originals, possible location metadata and masks. History may contain paths and excerpts. Keep `%APPDATA%\TidyPet` private.
* File recovery and icon placement are checked separately. Edits, locks, conflicts, auto-arrange or a new monitor layout can prevent exact recovery. Windows may rearrange icons at sign-in. Keep independent backups.

## Demo and Windows tests

**v0.9.0 preview** · Recorded on an isolated Windows desktop using Explorer and synthetic files. [Watch the demo](https://github.com/Micky0715/desk-pet-organizer/raw/refs/heads/main/docs/v0.9.0/media/demo.mp4) · [Footage and credits](docs/v0.9.0/media.md) · [Windows measurements](docs/v0.9.0/windows-live-validation.md) · [Test report](docs/v0.9.0/draw-to-life-test-report.md) · [Preview notes](docs/v0.9.0/release-notes.md)

**v0.8.0** · [Product tour](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-demo.mp4) · [Windows recording](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-windows-live.mp4) · [Release report](docs/v0.8.0/release/final-report.md)

## FAQ

**Will it move existing folders?** It works on loose top-level files, skipping folders, shortcuts and system items. Layout choices can move icons.

**My files are back. Why did an icon stay put?** Normal recovery respects icons you moved later. In **整理记录**, open **重试图标恢复** if available and review the conflicts. Confirming **恢复整理前的完整图标布局** can replace manual positions. See the [recovery guide](docs/guide/recovery.md) if the display setup or auto-arrange setting has changed.

**Why didn’t my pet jump?** The jump is in v0.9.0. Check **起跳动画**, quiet mode and reduced motion in the app and Windows. Close the panel to keep the pet in the tray. Choose **退出** to quit.

**Does the photo crop look off?** Adjust the frame, erase the background or choose the body manually. The eye layer is optional. [Troubleshooting](docs/guide/troubleshooting.md)

## Development

Electron, a native x64 Explorer helper and local ONNX Runtime on CPU. On Windows x64 with Node 24 and Visual Studio C++ Build Tools, run `npm ci` then `npm start`.

[Build and test](docs/guide/development.md) · [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [Contribute](CONTRIBUTING.md) · [Report a security issue privately](SECURITY.md)

## License

[MIT code](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Head detector weights, CC BY-SA 4.0](models/pet-head/NOTICE.txt)
