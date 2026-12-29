# Capturing Draw to Life on Windows

This directory contains the guest-only recorder, input driver and offline evidence tools. The application ships without them. For a quick functional run, use `npm run test:draw` and `npm run test:carry` on Windows. Those tests use temporary storage and a simulated shell. They do not establish what Windows displays.

## Prepare an isolated session

Use the disposable offline VMware lab in [the Windows verification guide](../windows-lab/README.md) with a fresh snapshot, an unlocked standard local session named `TidyPetLab` and machine name `TIDYPET-W10` or `TIDYPET-W11`. Keep shared folders, accounts, cloud sync, personal documents and notifications out of the guest. Recording captures **everything visible on the primary monitor**, including the taskbar. Do not run it on a personal desktop. The driver checks the guest, user, desktop and token before accepting any actions.

1. Build TidyPet using `npm ci` and `npm run dist` with the x64 Visual C++ tools available. From x64 Developer PowerShell run `./scripts/draw/build.ps1 -Output C:\LabBuild\Draw`. Choose a new output directory. Copy only DrawLab.exe, TidyCapture.dll and strokes.txt to a new folder inside the guest. Copy the built desktop-icons.exe separately to `C:\Lab` for layout checks.
2. Use Python 3.11+ with Pillow, NumPy and OpenCV for the offline tools. Create new test data with `python scripts/draw/fixtures.py draw-report.zip`. The PDF includes a real uncompressed RGB chart. The four PNG files share one destination. Transfer the ZIP to `C:\Lab` in the guest.
3. In the guest use a clean desktop with just the Recycle Bin in the top-left cell. Keep grid alignment on and auto-arrange off. Extract the five fixtures to the current user’s desktop and create one empty folder named **桌宠整理** there. Set one display and use the default Windows wallpaper. Run the UTF-8 [optional positioning script](place.ps1) with `-Disposable` in PowerShell 7. In Windows PowerShell 5.1 use `& ([scriptblock]::Create([IO.File]::ReadAllText((Resolve-Path .\place.ps1)))) -Disposable`. It checks the identities against the ZIP first. The coordinates are for these synthetic icons only.
4. Start TidyPet in the guest. The optional argument `--draw-metrics` writes renderer frame timing to `draw-metrics.jsonl` inside the app profile. Use UTC-independent relative timestamps in the take log to locate the actual frames. The display recorder and the renderer use separate clocks.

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
