# Arrange desktop icons · 图标排列

Choose **我的桌面**, open **整理选项** or click the current layout next to **桌面图标**. The choice is remembered. **对比预览** estimates grid positions using checked files and expected new directories. Actual layout uses Explorer's grid after the moves. **只整理图标** asks for confirmation, does not move files and can be undone separately.

选择「我的桌面」，点「桌面图标」旁的排列方式或「整理选项」。记住上次选择。「对比预览」按已选文件和预计新建目录推算，实际使用文件移动后资源管理器返回的网格。只想填空位时点「只整理图标」并确认，这一批只改图标坐标，也能撤回。

| Mode | Effect | 效果 |
| --- | --- | --- |
| 保留左侧 4 列 | Default. Pin those icons, fill holes there first, then pack the rest. | 默认固定前四列已有图标，先用后方图标补齐空位，剩余靠左。 |
| 全部靠左 | Pack top to bottom in the original column order. | 按原列顺序从左上开始，由上到下排满。 |
| 按类型排列 | Apps and shortcuts first, followed by folders, documents and other items. | 先应用和快捷方式，再文件夹、文档等，只改变坐标。 |
| 保持原位 | Leave other icons alone. Still attempt to restore moved files' coordinates on undo. | 不重排其余图标。撤回时仍尝试还原归档文件坐标。 |

## When the grid changes · 预览和实际有差异时

- Only Desktop mode adjusts icons. Sample and custom folders never request a desktop layout. Each display uses its own work area. New files or a display change can invalidate a preview.
- If Windows auto-arrange is on, or positions cannot be read, filing can proceed without layout. Change **View → Auto arrange icons** yourself in the desktop context menu if desired. TidyPet does not toggle system settings.
- Local snapshots include the original coordinates and identifiers. Manual decisions in the same batch reuse that snapshot. Undo newer batches first. File recovery runs before coordinate restoration. Versions up to 0.2 had no coordinate snapshots.
- In v0.8.0, choose **恢复整理前的完整图标布局** for all original icons. This also reverts any manual repositioning of those icons after filing. Clear the checkbox to restore only directly affected icons. **保持原位** starts with the checkbox off. The app protects newcomers and detected replacements. New snapshots include hashes of local file IDs where available. Older snapshots only have a parsing-name hash and item type.
- TidyPet waits for Explorer to settle and compares each original position. A retry reads the current layout and leaves the recovered files alone. **重试图标恢复** retries a partial result. **重新核对图标** checks an earlier success again. Both show counts before confirmation. Free blocked cells or restore the old display configuration first. Original overlaps may be refused by Windows even when restoring the full snapshot.

只在系统桌面调整图标。每台显示器按自己的可用工作区计算。资源管理器无法读取或开启「自动排列图标」时会提示仅处理文件。需要自定义时可自行在桌面右键「查看」中关闭自动排列，再重新预览。程序不会切换系统设置。

## Restore the layout · 恢复整理前的布局

![Restore the original layout, simulated desktop · 旧记录重试窗口，模拟桌面](../media/restore-snapshot.png)

The numbers above come from an isolated test. 图中为合成样例，实际数量以你的记录为准。

每批移动前在本机记录坐标、网格和标识摘要，后续人工确认沿用同一快照。按从新到旧的顺序撤回。恢复时先放回文件，再等待桌面稳定，逐个读回核对原图标位置。

1. 在「整理记录」找到对应批次。文件仍在归档目录时点「恢复这批」。文件已经放回时点「重试图标恢复」或「重新核对图标」，可以先看当前差异，取消不会改动布局。
2. 勾选「恢复整理前的完整图标布局」会尝试放回所有原图标，包括 Windows 连带挪动的图标和你后来手动调整的原图标。取消勾选只处理本批调整的图标和放回的文件图标。「保持原位」第一次撤回默认不勾选。
3. 确认后查看核对数量。新图标不会被挪开。原位被占时可以自行腾出位置，等资源管理器刷新后重试。显示配置变更时先恢复原来的分辨率、缩放及屏幕设置。单独重试图标不会再次移动文件。

新快照在可用时记录本地文件身份的摘要，跳过能识别出的同名替换项。旧快照只有路径标识摘要和图标类型，不能区分所有同名替换。原图标未找到只表示当前桌面视图中未匹配到该项，请在「文件明细」单独核对路径。

原先有图标重叠时会在预览和确认中提示。完整布局只会尝试让同一组原图标回到原本共享的格子。若 Windows 拒绝重叠，会优先恢复能放回的其余图标。坐标核对不包含重叠图标的前后层次。0.2 及更早批次只能按记录恢复文件。

[Recovery · 文件恢复](recovery.md) · [Simulated tour · 模拟桌面演示说明](../../scripts/demo/README.md)

[English home](../../README.md) · [中文首页](../../README.zh-CN.md)
