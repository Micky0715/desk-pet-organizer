<p align="center">
  <img src="docs/media/logo.png" width="88" alt="TidyPet">
</p>
<h1 align="center">TidyPet</h1>
<p align="center">
  <strong>Your pet’s face, tiny paws and a desktop to tidy.</strong><br>
  Turn a photo into a walking companion. Watch it carry files into folders, then undo the batch if you change your mind.
</p>
<p align="center">
  <img alt="Windows 10 / 11 x64" src="https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-427789">
  <img alt="Free and open source" src="https://img.shields.io/badge/Free-open%20source-39735c">
  <img alt="Local-first" src="https://img.shields.io/badge/Local--first-26604e">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/github/license/Micky0715/desk-pet-organizer"></a>
  <a href="https://github.com/Micky0715/desk-pet-organizer/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Micky0715/desk-pet-organizer"></a>
  <a href="https://github.com/Micky0715/desk-pet-organizer/releases"><img alt="Total downloads" src="https://img.shields.io/github/downloads/Micky0715/desk-pet-organizer/total"></a>
</p>
<p align="center">
  <strong><a href="docs/guide/development.md">v0.8.0 source preview</a></strong> · <a href="https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.5.0/TidyPet-0.5.0-portable-x64.exe">Download v0.5.0</a><br>
  <a href="README.zh-CN.md">简体中文</a> · <a href="#quick-start">Quick Start</a> · <a href="docs/media/demo.mp4">Full demo (47s)</a>
</p>
<p align="center">
  <img src="docs/media/hero.gif" width="960" alt="A kitten photo becomes a scarf-wearing companion that runs across a simulated desktop carrying files.">
</p>

**v0.8.0 source preview** · The film shows a real kitten and real file operations on a simulated desktop. The [public v0.5.0 release](https://github.com/Micky0715/desk-pet-organizer/releases/tag/v0.5.0) has the earlier editor. To try photo buddies and the paint bucket, [run this version locally](docs/guide/development.md). The interface is in Chinese.

## Give your pet a tiny job

Open **大头萌宠** and try the included kitten. TidyPet removes the background, finds the head and samples the coat on your PC. Check the ears, pick a scarf and watch the paws close around a document. Adjust the crop or switch to a dog, cat or round plush body at any time.

![Four real pets beside their transparent stickers and small cartoon bodies](docs/v0.8.0/motion.png)

[Compare all four pets in motion · 20s](docs/v0.8.0/motion.mp4) · [Individual GIFs](docs/v0.8.0/comparisons.md) · [Compare three proportions](docs/v0.8.0/ratios.png) · [See six automatic crops and their limitations](docs/v0.8.0/automatic.png)

- **Photo buddy** · The original face stays pointed the same way, even when the body turns. Mark both eyes and enable the [expression overlay](docs/v0.8.0/expressions.png) for optional blinks, sleepy lids and shy cheeks.
- **Full-body sticker** · Switch to **全身贴纸** for the whole silhouette. Erase leftover scenery or paint back a paw. The initial cutout stays available.
- **Drawing** · Start with a transparent canvas. One sketch is enough to walk, lean and carry a file.

[Photo to pet](docs/media/photo-to-pet.gif) · [Editor](docs/media/buddy-editor.png) · [Photo credits](docs/v0.7.0/photo-credits.md) · [Cutout evaluation](docs/v0.7.0/cutout-benchmark.md) · [Head detection](docs/v0.8.0/model.md)

## Draw Your Own Companion

Draw an outline with **B**, choose a color, press **G** and [click inside to fill](docs/media/paint-bucket.png). Paint sits beneath the lines. **E** erases and **Ctrl+Z** undoes the last step. Use **更换形象** on the panel to [switch pets](docs/media/pet-gallery.png) or reopen the source photo.

![Drawing and filling a kitten before it lands on the desktop](docs/media/draw-to-pet.gif)

## Watch Your Pet Get to Work

![The cat runs, picks up a file, pushes a cart and delivers it](docs/media/pet-carrying-files.gif)

The file log drives the animation. A [large batch](docs/media/batch-organization.gif) gets a few representative trips. Skip the animation any time. If Explorer positions are unavailable, your pet stays close to home.

## From Messy to Tidy

![The same simulated desktop before and after a verified batch](docs/media/before-after.png)

In this run, 33 of 35 loose files went into eight folders. Two notes stayed put. An older résumé kept its name and the incoming copy became `Resume (2).pdf`.

## Changed Your Mind?

![Undo brings the files back to their previous locations](docs/media/undo.gif)

[Undo a batch](docs/guide/recovery.md) even after a restart. Changed, locked or conflicting files stay put for review. On the Windows desktop, you can also [restore icon positions](docs/guide/desktop-layout.md). A changed display, occupied cell or Windows auto-arrange can prevent an exact match. Native cross-desktop delivery still needs an isolated Windows Shell run.

## Your Files Stay Yours

Photos, document excerpts and optional Chinese and English OCR are processed on your PC. Both models are bundled. Applying a photo saves a private local copy of the original, including any embedded metadata, along with the editable masks. You confirm the scope and destinations before files move. Local history can contain paths and short excerpts.

## Quick Start

1. [Check the download](docs/guide/quick-start.md) against the published [SHA-256](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.5.0/TidyPet-0.5.0-portable-x64.exe.sha256). Start the portable app.
2. In v0.8.0, open **大头萌宠** and click **先用小橘猫试试**, or choose a drawing or full-body sticker. Click **让它上桌**.
3. Open **样例体验** (sample). Organize it, then choose a destination for the quote in **待确认** (review).
4. Click **恢复原样** (undo). Try a spare folder before choosing your own desktop.

## Features

| Task | What you control |
| --- | --- |
| [Create a pet](docs/guide/custom-pets.md) | Drawing, JPG/PNG, transparent images, size and where the pet lands |
| [Choose a source](docs/guide/file-organization.md) | Desktop or one folder. Only top-level loose files are considered. |
| [Check suggestions](docs/media/topic-preview.png) | One archive by type, or approved topic folders at the source |
| Keep things quiet | Bubbles, walks, reminders, motion and delivery speed |

## How It Works

The app proposes a crop and a body. You choose the look. File operations have their own preview and confirmation. Successful moves trigger the trip, and the journal remains available if you skip it.

## FAQ

**Is it free?** Yes. No account or API key is needed.

**Internet or GPU required?** No. The Windows 10/11 x64 app runs on the CPU. Your pictures stay local.

**Which images work?** JPG, JPEG and PNG. For a tricky scene, crop and retry, brush the mask, or keep the original image.

**Can I recover files?** Use the history for that location. Check any skipped items and keep backups.

**How do I quit?** Right-click the tray icon and choose **退出**. Closing the panel leaves the pet running.

**Why the Windows warning?** The portable executable is unsigned. Verify its source and checksum. See [troubleshooting](docs/guide/troubleshooting.md).

## Roadmap

- **Released** · v0.5.0 drawing, photo import, organization and undo.
- **In progress** · v0.8.0 photo buddies, saved photo projects and paint bucket.
- **Planned** · Isolated Explorer and mixed-DPI verification.
- **Exploring** · More control over multi-pet photos.

[Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md)

## Development

On Windows x64 with Node 24 and Visual Studio C++ Build Tools, run `npm ci`, then `npm start`. [Build and test](docs/guide/development.md) · [Re-record the demo](scripts/demo/README.md) · [v0.7 baseline](docs/v0.7.0/performance-report.md) · [v0.8 checks](docs/v0.8.0/final-report.md)

## Contributing

[Contribute a fix or a test](CONTRIBUTING.md) · [Report a security issue privately](SECURITY.md)

## License

[MIT](LICENSE) covers the app code. [Third-party notices](THIRD_PARTY_NOTICES.md) cover dependencies and photo credits. The [head detector weights](models/pet-head/NOTICE.txt) are CC BY-SA 4.0.
