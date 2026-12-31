# Changelog · 更新日志

## 0.9.0 · Draw to Life · Unreleased / 待发布

[Release notes and upgrade guide · 发布与升级说明](docs/v0.9.0/release-notes.md) · [Design · 设计](docs/v0.9.0/draw-to-life-design.md)

* Draw on a transparent board and let the same strokes leap out of the window. Save an editable two-layer project or reopen an older drawing as a flat copy. The gallery keeps the edit button visible as the collection grows.
* Watch a doodle lean, bounce, lift a heavy file and push a cart. Delivery follows confirmed, successful operations. Existing history and restore checks still apply.
* Re-try a cancelled jump without redrawing. Turn off the jump in the editor, or use quiet or reduced motion settings. The landing planner uses the work area and can look for free space between desktop icons.
* 透明画板新增「让它活过来」「保存画稿」「继续画」和起跳开关。保留笔迹与填色两层，旧版手绘可作为单层副本继续编辑。形象库中的操作按钮保持可见。
* 手绘桌宠会蓄力、跳出窗口、回弹、好奇张望，搬大文件时会使劲和冒汗。搬运回放只展示确认后成功的操作，保留原来的历史记录和撤回检查。
* 自动落点会尝试避开桌面图标。取消起跳可以直接重试，安静模式或减少动态效果时可以直接上桌。

## [0.8.0](https://github.com/Micky0715/desk-pet-organizer/releases/tag/v0.8.0) · 2026-12-29 · Windows x64

[Change and upgrade guide · 完整发布与升级说明](docs/v0.8.0/release/release-notes.md) · [Verification report · 发布验证](docs/v0.8.0/release/final-report.md)

This release includes the work from the 0.6 and 0.7 development versions. The portable EXE and the ZIP are unsigned. Exit v0.5.0 from the tray before opening the new version. Extract the ZIP into a fresh directory.

这个版本合并了 0.6 和 0.7 开发阶段的改动。两个下载包均未签名。请先备份重要文件，从托盘退出 v0.5.0。选择 ZIP 时请解压到新文件夹。

- Confirm destinations before filing and replay successful moves with an optional, click-through animation. Watch a larger file slow your pet down or see several items ride in a cart. Switching applications interrupts the full desktop trip.
- Fix clicks blocked by transparent pixels on Windows 11. Keep the pet itself interactive during normal use.
- Improve icon recovery for overlapping and full grids, protect existing destination folders from replacement and preserve file times during cross-volume recovery on Windows. Report incomplete recovery separately.
- Bundle the x64 CPU runtime dependencies and remove unused resources. The portable launcher now shows a startup image. Extracting the ZIP once gives a faster way to start on subsequent visits.
- Tune uncertain body suggestions without changing the model weights. See the [independent test sets and remaining errors](docs/v0.8.0/release/model-review.md).
- 归档前可选移动时最小化面板，观察真实桌面上的拾取、重物、推车与送达。切换应用时收起跨桌面的动画，透明区域继续响应下层操作。
- 修复 Windows 11 透明区域挡住点击、拖动偏移，改善重叠、溢出及重定向桌面的图标恢复。检查历史中的文件与目录身份，跨盘移动保留文件时间。补齐 ONNX 所需的运行库，减少打包冗余。

- Turn a photo into a cat, dog or plush companion. The offline detector suggests a head, the coat follows the photo, and the editor offers three proportions and four accessories. A separate, optional layer follows two user-marked eye positions.
- Reopen saved photos and switch between a full-body sticker and an articulated body. The original bytes, automatic alpha and both edited masks stay in application storage on this PC.
- Paint enclosed regions with G and undo or redo a fill. Quickly reopening the editor no longer races a previous close event.
- 新增实拍大头与卡通小身体、耳尖保护、框选修正、旋转缩放、独立表情和动作预览。保留全身贴纸、手绘及旧形象。
- 保存照片后可继续编辑，原片和初次抠图可找回。画板支持分层填色与撤销重做。修复快速关闭后无法立即重开形象编辑器的问题。

## 0.7.0 · Development milestone · 本地预览

- Create a pet from a JPG or PNG using bundled U²-NetP on the CPU. Compare the result, retry a crop, erase or restore the mask and save a named companion. A basic method and the original remain available.
- The tabby, photos and drawings can pick up files, push a cart and return items on undo. Confirmed journal events drive the trip. Reduced motion, nearby routes and skipping keep the animation optional.
- Fix hidden windows stalling on busy Windows systems. If a scanned page fails to render within 30 seconds, keep the file for review and allow a retry.
- Add [licensed photo evaluation](docs/v0.7.0/cutout-benchmark.md), [performance measurements](docs/v0.7.0/performance-report.md) and a [47-second simulated desktop tour](docs/media/demo.mp4). Explorer validation followed in 0.8.0.

离线抠图可对比原图、裁剪重试、擦除和补回。支持给形象命名、调整拿取位置。内置猫、手绘和照片会根据实际移动结果搬运、推车和送回文件。可以减少动态效果或跳过动画。修复高负载下窗口启动停滞的问题。扫描件渲染超时后可重新读取。新版演示使用隔离测试文件和模拟桌面。当时未单独发布。

## 0.6.1 · Development milestone · 图标恢复修复

- Desktop undo can replay the full snapshot, including original icons displaced by Explorer. Clear the checkbox to limit it to the batch. Later arrivals and detected replacements stay put.
- Wait for a stable icon list, re-plan after partial writes, and verify the whole original layout. The history view can recheck icons independently of file recovery, including older incomplete records. Windows can still reject overlap or reposition icons.

系统桌面可勾选「恢复整理前的完整图标布局」，包括资源管理器连带挪动的图标。关闭该项可保留其他手动位置。新增图标和能识别出的同名替换项受保护。放回文件后等待桌面稳定，部分写入会重新计算。仅在所有原坐标核对通过时显示完整恢复。已撤回的批次可从历史单独核对和重试图标，无需再次操作文件。

## 0.6.0 · Development milestone · 本地候选版

- Draw a pet, receive a metadata-only suggestion and check the selected source at the top of the panel. New work, partial failure, review and restore states follow task events. Idle actions, walks and bubbles are optional.
- Preview a group of files, change their destination together, and see actual results, elapsed time and restore options. Topic suggestions consider competing project codes and provide reasons. Preferences only activate after consent.
- File operations record evidence before moving, stream SHA-256 across volumes, detect stale plans and route incomplete or duplicate copies to manual review. The settings page adds strict verification.
- Added bilingual guides, a reproducible isolated tour, a labeled synthetic evaluation, Windows checks and portable verification. Updated PDF processing and bounded background resources.
- Fixed repeated Windows notifications after a monitored directory disappears. A damaged image no longer breaks the OCR queue. The home panel shows outstanding restores and flags layout warnings.

增加元数据提醒与任务动作、批量改去向、结果统计、主题证据和可管理的偏好。补强跨盘校验、异常复核、并发保护及重启撤回。修复监听目录消失后持续占用 CPU、坏图中断 OCR 和首页未显示撤回冲突的问题。新增双语指南、可复现演示、合成评测与便携版验证。当时未单独发布。

## [0.5.0](https://github.com/Micky0715/desk-pet-organizer/releases/tag/v0.5.0) · Public build · 公开版本

Includes in-panel pet selection, custom drawing and photos, source-specific previews, centralized and topic filing, icon layout and batch undo.

支持面板换形象、手绘或导入照片、选择整理位置、集中与主题归档、桌面排列和整批撤回。
