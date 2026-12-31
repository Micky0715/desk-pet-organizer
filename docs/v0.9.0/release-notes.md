# TidyPet v0.9.0 · Draw to Life

**Release candidate · 发布候选** · Windows 10 / 11 x64 · 简体中文界面

This page describes the v0.9.0 source preview and candidate builds. The [public release](https://github.com/Micky0715/desk-pet-organizer/releases/latest) remains the download for general use until v0.9.0 is published.

本页介绍 v0.9.0 源码和候选包。正式发布前，仓库首页仍指向已公开的稳定版。下方校验值只适用于本次 v0.9.0 候选包。

## 画完最后一笔

1. 初次打开选择「画一只」，已有桌宠可从面板点「更换形象」。按 **B** 画线，**G** 填色，**E** 擦除。只画一个点也能试。**Ctrl+Z** 撤销，**Ctrl+Y** 重做。
2. 点「让它活过来」。画稿先保存在本机，桌宠在画板里压低身子，再越过窗口边框，落地后回弹、张望。按 **Esc** 可取消起跳。
3. 只想保存就点「保存画稿」。回到「形象库」选中画稿，点「继续画」可改线条和填色。关闭「起跳动画」可直接上桌。安静模式、减少动态效果和 Windows 的相关偏好也会跳过起跳。
4. 在「样例体验」中先看每个文件的去向。确认后能看到手绘角色抱文件和推车。要撤回，在结果页点「恢复原样」，或者重启后进入「整理记录 → 恢复这批」。

照片模式、主题归档、选定文件夹、预览、冲突保护和历史记录仍可用。搬运回放取自实际成功的操作。多份文件同去一处时可以合用一辆小车，大批量会挑选代表性的几趟。跳过动画不会撤回已经完成的移动。

## First minute with a doodle

Choose **画一只** from the welcome screen or **更换形象** on the dashboard. Draw with **B**, fill a closed area with **G** and erase with **E**. Choose **让它活过来** to save and jump. The same strokes squash, clear the window, bounce and look around. Click or drag the new pet. Press **Esc** during the jump to cancel.

Use **保存画稿** to save without switching. Open **形象库 → 继续画** to edit the paint and ink again. You can uncheck **起跳动画**. Quiet mode, reduced motion and the Windows motion preference also apply.

Start with **样例体验**. Review destinations and confirm before moving files. Watch the doodle struggle with a heavy document or push a cart of related deliveries. These are replays of successful actions. Large batches show selected trips. Skipping playback does not undo the batch. Choose **恢复原样** or reopen **整理记录 → 恢复这批** after restarting.

## Upgrade · 升级

* Exit the old app from the tray. Back up the entire `%APPDATA%\TidyPet` folder and any important files separately. Keep files that belong to an outstanding undo at their recorded locations. Choose one candidate build. Extract the ZIP into a fresh directory and retain all files next to `TidyPet.exe`, or run the portable EXE. Both use the current Windows profile. The portable EXE extracts on every launch and can take over a minute on a slow machine.
* 从托盘完全退出旧版。先备份整个 `%APPDATA%\TidyPet` 和重要文件。待恢复的文件请保留在记录的路径。ZIP 请完整解压至新目录后运行 `TidyPet.exe`，也可以单独使用便携 EXE。两者共用本机资料，EXE 每次都要解压，速度慢的设备上可能需要一分多钟。
* Existing hand-drawn sprites can be reopened as flat copies. The originals remain in the gallery. New two-layer projects live in `drawings`. Editing history is per session. Back up before trying an older build with newer data.
* 旧版手绘 PNG 可以单层副本继续画，旧形象仍在库中。新版的 `drawings` 保存两层画稿，撤销栈仅在编辑期间有效。降级前请保留完整备份。

## Integrity · 包完整性

Both builds are unsigned. Windows may show a warning. Verify the file and its source before opening. 两个包均未签名。Windows 可能显示安全提示，请核实来源和校验值。

| Candidate | Bytes | SHA-256 |
| --- | ---: | --- |
| `TidyPet-0.9.0-portable-x64.exe` | 131,441,573 | `9a40dd4073bddbe60c4b4718e3c04ca14b091c6635b75a9764affb918c77798a` |
| `TidyPet-0.9.0-windows-x64.zip` | 194,645,948 | `03ea015eadb4206deea58a7ce694ebd2bc163ff910fb8a2dcb3dccb1cf31d361` |

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\TidyPet-0.9.0-portable-x64.exe
Get-FileHash -Algorithm SHA256 -LiteralPath .\TidyPet-0.9.0-windows-x64.zip
```

## Limits · 使用边界

* One active pet at a time. The editor may move or restore to expose space. On a crowded desktop the pet can still overlap icons. Frame cadence depends on the device. The jump stays on the editor's monitor.
* 同时只有一只活动桌宠。必要时窗口会还原或让出空间。桌面太满时仍可能挡到图标，实际流畅度受设备影响。跳跃在画板所在的显示器内完成。
* File and icon recovery are separate. A changed file, a name conflict, a lock, Explorer auto-arrange or a different screen layout may require review. No recovery mode replaces a backup.
* 文件与图标分别恢复。文件修改、重名、占用、自动排列或显示器变化都可能需要人工复核。请保留独立备份。
* Local history can contain paths and short excerpts. Saved photo projects include copies of the originals, which may have location metadata. Keep profiles out of shared screenshots and archives.
* 本地记录可能含路径和内容片段。已应用的照片草稿会保存原片，可能包含位置信息。分享时请避开个人资料。

[Source for the Windows builds](https://github.com/Micky0715/desk-pet-organizer/commit/dbaac30637a3a14c0e7d968e76a576b93c5f6697) · [Design](draw-to-life-design.md) · [Validation](windows-live-validation.md) · [Recovery guide](../guide/recovery.md)
