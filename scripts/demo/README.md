# Re-record the TidyPet tour

For v0.9.0, see [Draw to Life on a real Windows desktop](../draw/README.md). The legacy tour below remains available as a separate exercise.

Use Windows x64, Node 24, the locked packages (`npm ci`) and the working copy with [the local model](../../models/u2netp/NOTICE.txt). The ordinary demo runs the actual app with a fresh profile in a temporary folder. Its Explorer view, illustrated wallpaper, clock and taskbar are simulated. It does not use the logged-in desktop, screen recording, microphone or network.

| Command | Result |
|---|---|
| `npm run demo` | Record, export, decode and check the set under `dist/demo-v0.9.0/preview`. |
| `npm run demo:buddy` | Render the six-input automatic sheet, three proportions, independent expressions, twelve poses, four GIF loops and a 20-second side-by-side clip using the two bundled models. Also refresh the welcome example. Add `-- --draft` for review under `dist/pet-head-dev/previews`. |
| `npm run demo:record` | Record the app and keep the successful session ID under `dist/demo-v0.9.0`. |
| `node scripts/demo/role-comparison.js` | After recording, verify the three saved images against their recorded hashes. Render a new three-mode loop in the preview directory. The [v0.8.0 recording](../../docs/v0.8.0/three-modes.gif) stays in the archive. Use `--draft` for a contact sheet only. |
| `npm run demo:export` | Rebuild from that session. Add `-- --draft` to write only to a fresh session subfolder. |
| `npm run demo:photo` | Run the workflow and export the photo sequence only. |
| `npm run demo:carry` | Run the workflow and export the journey and batch GIFs. |
| `npm run demo:validate` | Check MP4/GIFs and the last local recording. A clean checkout checks the [saved aggregate evidence](../../docs/v0.8.0/demo-validation.json) and media hashes. Add `-- --archived` to repeat that check even with a local session. |
| `npm run test:carry` then `npm run demo:review` | Produce `dist/v0.9.0-checks/review/motion-review.mp4` and a contact sheet after a recording. |
| `npm run demo:windows` | Preflight only. Checks the native tool, x64 runtime, recorder options, syntax and encoder. |

## What the viewer is seeing

The first shot marks the saved head selection on the cutout. The validator compares the box against the unedited crop in the [photo comparisons](../../docs/v0.8.0/comparisons.md).

The script loads [Austin Kirk’s kitten](../../docs/v0.7.0/photo-credits.md), waits for the local segmentation and head detector, and saves the full-body sticker. It reopens the saved photo, selects the cat body, adds a backpack and saves a real photo buddy. It draws a separate cat with the brush and paint bucket, checks the filled pixels, then reselects the saved buddy before the reminder, preview and receipt-driven file trips. The source contains 35 loose files, 2 inert shortcuts, existing folders, 2 undecided notes and an older copy of Resume.pdf. No files are moved before the final confirmation, including the extra consent to merge into an existing folder. The fixtures use fixed slots, seed 23 and varying group sizes.

The camera uses the saved alpha images, recorded UI frames, event labels and successful journal entries. It retimes the same Canvas code that rendered the live offscreen trip. Single and cart trips are representative replays after the file progress sequence. It never uses the visual endpoint as proof of file success. Both trips also require real offscreen frames from the running app. The standalone GIF has a shorter edit. There is no sound.

The test fails on stale frames, an exposed profile path, missing approvals, bad receipts, changed contents, different simulated coordinates or a failed overlay. Failed screenshots are only saved after the path filter. A watchdog stops a stalled child. The parent removes only its own new temporary directory. The most recent successful session is selected by `latest.txt`. A new run never empties an existing folder.

## Rehearse without screen capture

Run `npm run demo:windows -- -Rehearse` or, after a build, `node node_modules/electron/cli.js scripts/demo/windows-rehearsal.js --packed`. This uses a fresh temporary desktop, inert shortcuts and simulated Shell coordinates. It runs the same topic selection, second approval, conflict, forward and reverse journey checks as the native recorder. The rehearsal checks that the overlay has acknowledged the current operation before reading the frames. It never starts the screen recorder, calls the desktop helper or produces a native video. Its JSON goes to `dist/v0.9.0-checks`.

## Native Windows capture in a disposable lab

This is a separate workflow. It has not been run on a disposable Windows Shell in this workspace. Do not run it on a personal desktop. Use an offline, disposable Windows 10/11 x64 VM or a dedicated isolated local account called `TidyPetLab`. Keep the user and Public desktops empty except desktop.ini. Use the standard non-redirected Desktop, one 1920×1080 screen, visible taskbar and Recycle Bin, Auto arrange off, Align icons to grid on, normal-size icons and motion enabled. Close unrelated apps and disable notifications in that disposable session. Keep Windows Notepad and Paint available for two local shortcuts. Save a clean VM snapshot before seeding.

Put the project outside Desktop. In the isolated session, run these from its root.

```powershell
npm ci
npm run build:layout
npm run demo:windows
npm run demo:windows -- -Record -Disposable
```

Only the last command authorizes preparing the **real lab desktop** and capturing its display with FFmpeg gdigrab. It runs the real DesktopShell and Electron UI without the simulated provider. The script verifies fixture hashes, existing-target protection, shortcut preservation, both native routes, actual overlay states and before/after Explorer positions. An unavailable route fails native verification even when the files restore correctly. If a visual check fails after a completed move, the driver still attempts the approved reversal. An interrupted workflow retains the isolated profile and journal. The recorder stops after 180 seconds at the latest.

A successful run leaves `windows-live-demo.mp4`, inventories, icon readbacks and an isolated profile in a new `dist/demo-v0.9.0/windows-*` directory. Review it for focus, input, taskbar, pointer, timing and privacy. No automatic publication or copy to public documentation occurs. The restored fixtures intentionally remain for inspection. Reset the disposable VM snapshot for the next take. Diagnostics and unverified captures stay local.

## Timing and evidence

The archived source-preview film uses the original simulated movement clock. New sessions record `motionRevision` alongside the package version. The checker recomputes both trip durations with the recorded clock and checks the input, event counts, files, layout and decoded media. When inspecting a pre-revision export, it also requires an exact match to both saved validation records. Keep a copy of previously exported media and use `--draft` or a separate checkout when experimenting.

A simulated trip is useful for checking timing and contact points. The v0.8.0 Windows demonstration uses independent capture of the guest display. See [Windows checks](../../docs/v0.8.0/release/windows-validation.md).
