# Troubleshooting · 常见问题排查

| Symptom | Check | 排查 |
| --- | --- | --- |
| Nothing changed | A reminder opens a preview. Check the path, sample banner and selected count, then confirm the batch. | 提醒只打开预览。先看是不是「样例体验」，再核对实际来源路径、勾选数和最后的确认框。 |
| Some icons remain | Folders, public items and shortcuts are outside file moves. Read the skipped list and check whether automatic arrangement is on. | 文件夹、公共桌面项和快捷方式不会被归档。去「已跳过」看原因，确认是否开着自动排列。 |
| The pet covers a control | On small displays or at high scaling, drag the pet by its body to an unused part of the panel. The transparent area around it lets clicks through. | 小屏或高缩放时，桌宠可能挡住预览里的按钮。按住身体，把它拖到面板的空白处。周围的透明区域可以点穿。 |
| Destination changed | Refresh the preview after edits, renames or changing folders. Do not repeatedly confirm an old plan. | 文件、名称或目标目录变化后重新预览，旧计划不能重复执行。 |
| No topic | A singleton, conflicting codes, a failed read or insufficient evidence can prevent a group. Try a custom group or optional OCR on a small set. | 孤立文件、冲突、无法读取或证据不足会阻止分组。可自定义主题，或小批量尝试 OCR。 |
| Slow single-file launch | The Windows portable EXE extracts the program on launch. With the v0.8.0 Windows ZIP, extract the whole folder once and run `TidyPet.exe` from there. Keep its companion files together. | 单文件便携版启动时需要解压。使用 Windows ZIP 时，先完整解压，再从目录内运行 `TidyPet.exe`。请一并保留资源目录与运行库。 |
| OCR is slow | The first use starts a local worker. Fewer, clearer pages help. OCR can misread codes. Compare the source yourself. | 首次使用需启动本机识别。可减少文件数，使用清晰页面。识别可能看错编号，请核对原文。 |
| No notification | In Desktop mode check visibility, bubbles, full-screen status, the threshold and cooldown. Closing the panel alone does not quit. | 检查是否在系统桌面模式、桌宠和气泡是否可见、是否全屏、阈值和冷却期。关闭面板不会退出。 |
| The cutout looks wrong | Use crop and retry for one subject, compare on two backgrounds and brush the mask. Transparent PNG keeps its alpha. | 裁剪到一只宠物后「框内重试」，换深浅底检查，用「补回」和「擦除」修正。已有透明 PNG 保留透明度。 |
| Smart cutout unavailable | Try a smaller JPG or PNG, then basic cutout or original. Re-extract the whole build if model files are missing. | 尝试小于 24 MB、4800 万像素以内的 JPG 或 PNG。可用基础抠图或原图。检查模型文件是否齐全，不要下载来路不明的模型。 |
| No long delivery | Check motion preferences and foreground windows. Unavailable positions, multiple displays or custom folders can shorten the route. Verify actual results in History. | 检查动态效果、前台窗口。坐标缺失、多屏和自选目录时可能只在附近演示。实际结果以整理记录为准。 |
| Lost the pet | Use **找回桌宠** in the panel or right-click the tray. Exit older instances before switching builds. | 从面板或托盘右键「找回桌宠」。升级前退出旧版。 |
| Undo skipped items | Inspect history for locks, edits, occupied names, missing disks and icon collisions. Preserve copies before retrying. | 展开记录检查文件占用、修改、同名、断盘或图标占位，先备份再重试。 |

On Windows, [ONNX Runtime](https://onnxruntime.ai/docs/install/) needs the Visual C++ runtime. If the editor reports a loading issue, check the [Microsoft x64 v14 Redistributable](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist?view=msvc-170). Basic cutout and original image mode remain available.

若提示检查运行库，优先从上述微软页面安装或修复最新 x64 v14 运行库，再重启应用。请勿单独下载未知来源的 DLL。模型已随包提供，无需配置 Python、CUDA 或在线服务。

Proactive reminders are enabled by default for a visible pet on **我的桌面**. The loose-file threshold defaults to 28, adjustable from 5 to 500. The observer waits for stable metadata. Five new screenshots, seven new files, four files sharing a project code, or a two-week backlog can also qualify. Each kind appears at most once per local day, with an hour between reminders. **明天再说** pauses all for 24 hours. Turn **设置 → 桌面提醒 → 主动提醒** off to stop the observer.

在「我的桌面」且桌宠和气泡可见时默认启用提醒。默认阈值 28，可调 5～500。文件稳定后再判断。新增 5 张截图、7 个文件、4 份同编号文件或两周未整理且有文件积压，也可能触发。每类每天最多一次，提醒间隔至少一小时。「明天再说」暂停 24 小时，也可在「设置 → 桌面提醒」关闭主动提醒。

[Preview · 预览](file-organization.md) · [Layout · 图标](desktop-layout.md) · [Recovery · 恢复](recovery.md) · [Report problems without private data · 反馈](../../CONTRIBUTING.md)

[English home](../../README.md) · [中文首页](../../README.zh-CN.md)
