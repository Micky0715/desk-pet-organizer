# 从笔迹到桌宠 · Draw to Life

在「更换形象」里点「画一只」。画笔和填充共用透明画布，橡皮同时擦除两层。「保存画稿」只保存，「让它活过来」保存后起跳。回到「形象库」选中手绘形象，再点「继续画」就能改原稿。只想直接上桌可以取消勾选「起跳动画」。应用的减少动态效果、安静模式和系统的减少动态效果偏好都有优先权。

Focus the editor, choose **画一只**, draw with the mouse and click **让它活过来**. **保存画稿** keeps an editable drawing without changing the active pet. In **形象库**, select a drawing and choose **继续画**. Uncheck **起跳动画** to apply it immediately. Quiet mode, reduced motion and the system motion preference also skip the jump.

## What changes hands

| Phase | Owner | What stays visible |
| --- | --- | --- |
| Drawing | [Creator](../../src/renderer/creator/creator.js) | Line and paint composited on the checkerboard. Empty ink and paint disable both actions. |
| Preparation | [Main process](../../src/main/main.js) and [session](../../src/main/birth.js) | The canvas stays visible while the button acknowledges the click, the previous pet steps out of the way and a landing strip is made available. |
| Takeover | [Transparent surface](../../src/renderer/birth/surface.js) | After decode and compositor warm-up the same pixels are painted over the stationary source. The editor hides only the ink display and acknowledges the frame before motion starts. |
| Moving | [Clock and geometry](../../src/renderer/birth/flight.js) | A single transformed layer crosses the boundary. The editor, frame, desktop and taskbar remain real windows. |
| Contact and greeting | [Surface](../../src/renderer/birth/surface.js) | A second small sheet draws the ground shadow, dust, question and heart. |
| Idle | [Desktop actor](../../src/renderer/pet/pet.js) | The normal window paints a settled pose at the measured destination. After the first callback on the visible pet, it keeps the same pose for at least three more callbacks spanning at least 96 ms. Only then does the session retire the temporary surface and resume idle motion. |

Window creation and positioning take additional time before the 1,980 ms movement. Maximized windows restore first. If necessary the editor shifts before the ink starts to move. A successful jump normally leaves the dashboard restored so the user can reach the new pet. The session reverses its temporary sizing when it had to lower the minimum size.

### Keeping the drawing

* The [board](../../src/renderer/creator/creator.js) samples pointer coordinates in the original 480 × 480 space. Round caps and quadratic segments connect successive samples. Single clicks paint dots. Undo and redo retain the affected layers. A checkerboard only appears in the editor.
* [Drawing projects](../../src/main/drawing-project.js) store the complete transparent ink and paint planes in an app-local, versioned `.tdraw` file. A SHA-256 key covers both planes, including whitespace. The [store](../../src/main/artwork-store.js) checks the key on reopen and retains modified or shared projects during removal. The saved file does not include the session's undo stack.
* The [exporter](../../src/renderer/creator/cutout.js) trims to alpha above 16, scales proportionally and puts the subject four pixels above the bottom of a 400 × 400 PNG. The gallery can reopen an older hand-drawn PNG as a single-layer copy. Layers discarded by earlier releases cannot be reconstructed.
* A drawing only needs a visible outline or dot. The actor does not guess a face, attach a skeleton or mirror text. Optional grip and size controls remain available. The same image is used for idle sway, drag, hops, reactions and delivery.

### Where the jump goes

Measure the editor's CSS canvas and the painted box only after the window settles. Multiply CSS lengths by the page zoom **once**, then add the Electron content origin in screen DIPs. For a canvas of CSS width `W`, the ink centre is `content.x + zoom × (canvas.left + (box.x + box.w / 2) × W / 480)`. Use the bottom rather than the centre for vertical placement. Windows scaling applies at display time. A second DPI multiplier would move the launch point.

Use the monitor containing the panel, including negative origins. The landing area excludes the taskbar. Explicit corners win. On auto, the [native helper](../../native/desktop-icons.cpp) returns only visible icon coordinates for this query. The [shell adapter](../../src/main/desktop-shell.js) converts physical points to DIPs. It has a short timeout. If Explorer is unavailable or every slot is busy, the planner still keeps the pet in the work area. An icon-free slot cannot be guaranteed. Launching a drawing never rearranges icons.

The session measures the actual destination window after placing it. The scene covers the swept silhouette plus effect margins, confined to one screen. The compositor transforms a small ink canvas about its feet. During descent the same layer switches to the saved transparent sprite with the same visual bounds. The effects sheet is limited to 256 × 256 DIPs at up to 2× pixel density. The final pose uses the desktop actor's 150 DIP box and inset. GPU or compositor delays can still drop frames.

### The movement clock

| Milliseconds | Action |
| --- | --- |
| 0–200 | A tiny oscillation and two gold glints. |
| 200–400 | Press to about 79% of height while widening around a fixed baseline. |
| 400–650 | Stretch by up to 15.8%, then lift off at 430 ms. |
| 650–1,070 | Follow a time-shaped parabolic arc, lean in the direction of travel and ease over the apex. The direction and available height come from the measured space. |
| 1,070–1,220 | Ground contact, dust and a second compression. |
| 1,220–1,500 | Two diminishing rebounds, up to 28 and 9 DIPs. |
| 1,500–1,980 | Look both ways, show a question then a heart and settle exactly at the resting pose. |

The renderer uses elapsed time from animation callbacks. Skipping a frame advances the clock. The [restricted preload](../../src/main/birth-preload.js) exposes only the session handshake to the temporary surface. It has no file API, ignores pointer input and never takes focus.

## Interruption and file safety

A session locks repeat submissions, other pet changes and file execution. Escape, a close, an unexpected window move, focus loss, monitor changes, a renderer failure or a timeout cancel the handoff. The previous pet and its position are retained, the new drawing is still saved, and the temporary surface and listeners are released. If the editor is still open, the same drawing can be retried. A display change may require clamping the old position back on screen. A failed save leaves the canvas intact in the open editor.

Sorting still uses preview, explicit confirmation and the existing journal. The [receipt bridge](../../src/main/carry-events.js) and [journey](../../src/renderer/pet/journey.js) replay successful moves. A heavy single file (at least 8 MiB) can trigger an effort pose, sweat and a slower carry. A cart only groups real files with the same destination. A large batch can be represented by a few trips. Undo can show separate return paths. The paths on screen are explanatory. Closing a replay does not reverse a completed move. Use recovery in the panel for that.

The [replay window](../../src/main/carry-surface.js) retains the origin of the work area and trims unused room at the right and bottom. The [renderer](../../src/renderer/trip/trip.js) repaints the actor and cargo in separate small canvases. A moving target can expand the window back to the full area before the remaining route changes. The file journal remains authoritative.

## Reproduction

* `npm test` covers motion, projection, file recovery and storage. `npm run test:draw` exercises hidden Electron windows with an isolated shell. `npm run test:carry` verifies the file-operation interlock.
* [Guest lab and capture instructions](../../scripts/draw/README.md) describe real mouse input, monitor capture, file checks and the difference between callback cadence and display samples. The diagnostic switch `--draw-metrics` is opt-in. It logs timing, stage counts, approximate JS heap values and pixel ratio in the application profile.
