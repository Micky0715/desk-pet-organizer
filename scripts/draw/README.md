# Capturing Draw to Life on Windows

This directory contains the guest-only recorder, input driver and offline evidence tools. The application ships without them. For a quick functional run, use `npm run test:draw` and `npm run test:carry` on Windows. Those tests use temporary storage and a simulated shell. They do not establish what Windows displays.

## Prepare an isolated session

Use the disposable offline VMware lab in [the Windows verification guide](../windows-lab/README.md) with a fresh snapshot, an unlocked standard local session named `TidyPetLab` and machine name `TIDYPET-W10` or `TIDYPET-W11`. Keep shared folders, accounts, cloud sync, personal documents and notifications out of the guest. Recording captures **everything visible on the primary monitor**, including the taskbar. Do not run it on a personal desktop. The driver checks the guest, user, desktop and token before accepting any actions.

1. Build TidyPet using `npm ci` and `npm run dist` with the x64 Visual C++ tools available. From x64 Developer PowerShell run `./scripts/draw/build.ps1 -Output C:\LabBuild\Draw`. Choose a new output directory. Copy only DrawLab.exe, TidyCapture.dll and strokes.txt to a new folder inside the guest. Copy the built desktop-icons.exe separately to `C:\Lab` for layout checks.
2. Use Python 3.11+ with Pillow, NumPy and OpenCV for the offline tools. Create new test data with `python scripts/draw/fixtures.py draw-report.zip`. The PDF includes a real uncompressed RGB chart. The four PNG files share one destination. Transfer the ZIP to `C:\Lab` in the guest.
3. In the guest use a clean desktop with just the Recycle Bin in the top-left cell. Keep grid alignment on and auto-arrange off. Extract the five fixtures to the current user’s desktop and create one empty folder named **桌宠整理** there. Set one display and use the default Windows wallpaper. Run the UTF-8 [optional positioning script](place.ps1) with `-Disposable` in PowerShell 7. In Windows PowerShell 5.1 use `& ([scriptblock]::Create([IO.File]::ReadAllText((Resolve-Path .\place.ps1)))) -Disposable`. It checks the identities against the ZIP first. The coordinates are for these synthetic icons only.
4. Start TidyPet in the guest. The optional argument `--draw-metrics` writes renderer frame timing to `draw-metrics.jsonl` and replay timing to `carry-metrics.jsonl` inside the app profile. Use UTC-independent relative timestamps in the take log to locate the actual frames. The display recorder and the renderer use separate clocks.

## Run a take

Use the Chinese interface. Start with the dashboard in front, **我的桌面** selected, five checked items, and the default central filing target. This example clicks the actual confirmation buttons, moves all five disposable files, then undoes that batch. Check the preview before running any automated actions. The driver neither controls TidyPet via IPC nor imports artwork. Each stroke travels through the on-screen pointer tools. The slider uses the Windows accessibility range control.

```powershell
$steps = @(
  'check','files:original','#changePet','wait:850','board','blank','range:petSize:100',
  'record:take','wait:440','draw:cat','photo:board','birth:cat','wait:540','photo:idle',
  'drag:54:-32','touch','wait:900','enable:#allFiles','#runBtn','保持原位','wait:350',
  '#moveMinimize','wait:480','#moveYes','point:1190:858','trip','settled','wait:1030',
  'files:filed','touch','enable:#restoreBtn','wait:680','#restoreBtn','wait:640',
  '#restoreMinimize','wait:535','#restoreYes','point:1190:858','trip','settled',
  'wait:740','files:original','touch','wait:1450','end','check'
)
$driver = Start-Process -FilePath .\DrawLab.exe -ArgumentList (@('--disposable-vm','cat-a') + $steps) -WindowStyle Hidden -PassThru -Wait
$driver.ExitCode
```

* Use unique lowercase labels. For first use, omit `#changePet` and open the board from the welcome screen. For other roles replace both instances of `cat` with `rice`, `monster`, `stick` or `potato`. The timings and paths are in [strokes.txt](strokes.txt). Use a clear part of the screen for the parking point. Check every focus change. A failed assertion stops the run and saves a failure screen. Restore a partial batch from the app before retrying.
* For repeated launches, keep the process running, return to the dashboard and use `#changePet wait:850 #editDrawing wait:600 birth:again`. For edges, test `edge:left`, `edge:right` and `maximize` before drawing. `screen:other` requires exactly two active displays. Use `photo:label` for multi-monitor stills. The full-motion recorder accepts one primary display.
* For boundary cases, try `draw:dot`, `draw:thin`, `draw:thick`, `draw:edge`, `draw:tall`, `draw:wide`, `draw:apart` and `draw:erase` on fresh boards. Use `double:label` to double-click or `interrupt:cancel`, `interrupt:blur`, `interrupt:close` while in flight. Inspect the active character and saved draft afterward.
* Each recording is capped at four minutes. Real Windows Desktop Duplication frames and the live system cursor are stored as timestamped, lossless BGRA tile deltas. On a guest that embeds the mouse cursor in the image, check for a double cursor before filming. A renderer frame counter is not a monitor frame count.

The recorder reads each completed [Windows Desktop Duplication frame](https://learn.microsoft.com/en-us/windows/win32/direct3ddxgi/desktop-dup-api). It copies both ends of moves and all dirty regions from the new texture. A missing metadata buffer falls back to the full frame. Set the compiler flag `/DVERIFY_TILE_READER` for a diagnostic build that compares every reconstructed frame against a separate full readback before adding the live cursor. This extra transfer can slow recording. Maximal windows on virtual GPUs can give black GDI stills. Check these against the full-monitor recording before accepting any screenshot.

## Inspect the evidence offline

Copy the selected logs and recordings from the guest’s `%LOCALAPPDATA%\TidyPetDrawEvidence` to a private work folder. For a drawing, use the active pet filename in that guest’s `settings.json` and the matching companion’s `project` key to copy the exact PNG and `drawings/<key>.tdraw` alongside the log as `cat-a.png` and `cat-a.tdraw`. Keep profiles private. Do not put raw captures in Git.

```powershell
python scripts/draw/check_take.py cat-a.txt
python scripts/draw/check_take.py cat-a.txt --audit
python scripts/draw/check_take.py cat-a-take.tpv --frames 0 9000 15000 22000 --output review.jpg
python scripts/draw/review_births.py cat-a.txt cat-a-take.tpv inspection
python scripts/draw/decode.py cat-a-take.tpv cat-a.mkv --fps 30
```

Use one recording per log with unique birth labels for `review_births.py`. It tracks the dark outlines of the five supplied stroke sequences within the measured flight surface. The JSON includes per-sample bounding boxes, gaps and actual process counters. Inspect every flagged frame manually. A disconnected drawing, icon or text can also produce a second contour. A zero count applies only to acquired samples.

Choose the actual start, crossing, rebound and handoff times from the log and inspect adjacent samples. The audit compares the two transparent planes with the exported sprite and checks hashes in the three file states. Compare separate Explorer manifests for icon coordinates. The MKV uses lossless RGB video and nearest recorded samples with a frame map. Keep the original .tpv for irregular source timestamps. Neither the decoder nor the audit creates any replacement animation.

## Edit a take without fabricating motion

Use the Python packages above, SciPy and a build of FFmpeg with ffprobe, libx264, PNG and AAC. The tooling looks for the two Windows binaries in the project's npm dependencies first and then on PATH. Captions use Noto Sans SC VF, Segoe UI Bold, Segoe UI Semibold and Georgia Bold from the local Windows fonts folder. Point `TIDYPET_FONTS` at a folder with the corresponding licensed fonts if necessary. Do not include font files in the deliverables.

First make a two-second **uncut** sample with a 1920 × 1080 source. Save the following as `test.json` outside the repository, next to the guest recording `cat-a-take.tpv`. Set `ms` to the actual first source millisecond to display. Some drivers deliver an empty surface on the first poll. Inspect the recorded lead-in and start the cut at a complete frame before input begins. For this example the cue positions are arbitrary. For a real cut pick them using contact and compression frames, then listen back to the encoded audio.

```json
{
  "name": "test", "mode": "raw", "fps": 30, "width": 1920, "height": 1080,
  "frames": 60, "continuous": [0, 60],
  "shots": [
    {"start": 0, "end": 60, "source": "cat-a-take.tpv",
     "ms": 120, "view": [[0, 960, 540, 1920]]}
  ],
  "captions": [],
  "cues": [
    {"frame": 2, "name": "click", "db": -9},
    {"frame": 8, "name": "pencil", "db": -10, "end": 25},
    {"frame": 31, "name": "pencil", "db": -11, "variant": 1, "end": 46}
  ]
}
```

From the project root with a **new** output directory and the files above in `D:\Captures`, run the following commands. Never point the recorder at someone else's desktop. Keep the project, frame map and source takes together.

```powershell
$src = 'D:\Captures'
$dst = 'D:\Captures\first-cut'
$plan = Join-Path $src test.json
python scripts/draw/render.py $plan $src "$dst\check" --stills 0 10 23 37 52 59
python scripts/draw/foley.py $plan "$dst\sound"
python scripts/draw/render.py $plan $src "$dst\test.mp4" --wave "$dst\sound\mix.wav"
python scripts/draw/verify_video.py "$dst\test-silent.mp4" $plan --map "$dst\test-silent.frames.json"
python scripts/draw/verify_video.py "$dst\test.mp4" $plan --map "$dst\test-silent.frames.json" --sound
```

* Output frames start at zero. Ranges are half-open. Each `view` key contains an output frame, source center X and Y, and source width in monitor pixels. The camera eases between keys. The source height follows the aspect ratio. Set `bottom` to keep the taskbar clear. `mode` can be `raw`, `wide` or `vertical`.
* Time defaults to real speed. A shot with a `time` array uses pairs of output frame and input millisecond for linear speed changes. Reserve these for long drawing and navigation. `continuous` checks a single-source, normal-speed, monotone clock for the key jump.
* Put subtitles in `captions` with `start`, `end`, `zh` and an optional `en`. Surround a word in the Chinese title with asterisks for emphasis. Each sound cue uses one of the effects in [foley.py](foley.py). The mix and four stereo stems are written separately. Leave room for the final sound to decay.
* For a loop, use a shorter camera plan with an appropriate GIF frame rate such as 20 fps and render to a fresh `.gif` path without a WAV. The renderer keeps a lossless RGB intermediary. Check the loop seam, GIF palette, file size and playback in the README.
* Keep `hero-draw.json`, `hero-draw.mkv`, `hero-draw.frames.json` and `hero-draw.gif` in the same folder. Run `python scripts/draw/verify_loop.py path/to/hero-draw.gif`. It checks duration, opacity, missing frames and the infinite loop flag. `turn` is the mean absolute difference between the last and first displayed frames. `peak` measures the largest difference between adjacent frames within the edit. `palette_mae` measures the average error against the lossless video across all pixels and channels. Inspect any conspicuous change at the seam and the worst affected frame at actual size.
* The verifier checks frame count, decoding, empty frames, stream format, timing, geometry and the final AAC level. Match the silent and sound versions' `video_sha256`. Review every still candidate in context. Read the captions on a small screen, check that the entire subject stays in frame and listen to the final export. A clean verifier result alone cannot establish continuity or good timing.
* For a jump, use `python scripts/draw/check_framing.py cut.json cut-silent.frames.json inspection/cat-a-trace.json`. The example assumes the source file is `cat-a-take.tpv` and the `continuous` range starts before the click. The check maps each acquired outline into the output frame and flags overlap with subtitles. It works on measured contours of these five drawings. Inspect particles, the cursor, the window edge and the rest of the take separately.
