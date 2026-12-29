# Restore a batch · 恢复原样

![Returning synthetic files to a simulated desktop](../media/undo.gif)

1. Return to the same source under **最近使用**. Review the latest result or open **整理记录**. Click a filename to inspect the original path, archived path and evidence.
2. Choose **恢复原样** or **恢复这批**, review the count, then **确认恢复**. You can do this after a restart. Pending files remain untouched. Explicit rules and saved preferences survive.
3. Check the verified counts. TidyPet only removes empty folders it created for this batch after verifying their identities. Existing directories and later additions are preserved. Desktop batches then try to [restore icons](desktop-layout.md).

从「最近使用」切回原来源。在结果页点「恢复原样」，或进「整理记录」展开批次，点文件名核对两个路径和识别依据。点「恢复这批」→「确认恢复」。手动确认的移动属于同一批，重启后仍可恢复。未移动项保持原位。撤回不会撤销已保存的规则或偏好。只尝试移除身份一致、本批新建且仍为空的文件夹。最后检查图标恢复数量与提示。

### If Windows rearranges the desktop · 如果重新登录后图标又移动了

A successful check counts icons at the time of undo. Windows may arrange them again when you sign in, particularly on a redirected desktop. Check the current layout in the batch record. If necessary, use the [icon-only retry](desktop-layout.md) after Explorer finishes refreshing.

核对数表示撤回当时的位置。我们在一次重定向桌面测试中观察到，重新登录 Windows 时，桌宠尚未启动，系统已经把图标挪回左侧。如果文件已经放回，请等桌面刷新完毕，从那次整理记录中重新核对图标，需要时只重试图标恢复。

## If a move stops halfway · 操作中断时

Keep both locations and the local profile intact. Reopen TidyPet. In v0.8.0 the journal records intent before each move and restore. Recovery checks the two paths against file identity, metadata and available digests. **重新核对两处文件** refreshes the evidence without moving or deleting either copy.

保留两处目录与本机配置。重新打开 TidyPet。v0.8.0 在每次移动与恢复前先写日志。重启后按路径、文件身份、属性和可用摘要核对。在有「需核对」标记的记录中，先检查两处文件，再点「重新核对两处文件」。该按钮本身不会移动或删除文件。

| What you see | Safe next step | 建议操作 |
| --- | --- | --- |
| Both files exist | Preserve both. Compare contents, work outside the affected folders on copies, then recheck. | 两份都保留，先把副本备份到别处，核对内容和路径后再复核。 |
| Both missing | Check external disks, sync clients and backups. History contains no file data. | 检查外接盘、同步状态和备份。日志无法重建丢失的内容。 |
| Locked, changed or name taken | Close the editor or resolve the conflict after backup. No replacement is forced. | 关闭占用程序，先备份再解决冲突。程序不会强行覆盖。 |
| Old, incomplete record | Independently verify identity before confirming the legacy prompt. Undo is a separate action. | 仅在自行核对无误后才选「我已确认该归档文件的身份」。之后另行撤回。 |
| Icons still out of place | Resolve the grid warning and retry icons from History. | 排除坐标冲突后从记录重试，无需再次移动文件。 |

## Verification and backups · 校验与备份

Cross-volume moves in v0.8.0 verify streamed SHA-256 and recheck the source before removal. For same-volume moves, common documents and files up to 16 MiB receive digests by default. For other large files turn on **设置 → 隐私与完整性 → 严格校验此位置的全部文件** before filing. Additional reads take time. Modified items may require manual review even when names match.

跨盘复制会流式核对 SHA-256，删除源文件前再次确认身份和内容。同盘默认校验文件身份、常见重要文档和不超过 16 MiB 的文件摘要。其他大文件可在整理前为该位置启用严格校验，耗时可能增加。文件有改动时即使名字相同也可能需要人工处理。

Quit from the tray before backing up `%APPDATA%\TidyPet`. It includes local rules, pets, samples, paths, short evidence and journal entries. The normal history limit is 50 batches per source. v0.8.0 keeps older unresolved or in-flight batches for review. Keep a separate backup of your actual files.

完全退出后备份 `%APPDATA%\TidyPet`。其中有规则、桌宠、样例、路径、简短依据与记录。每个来源常规保留最近 50 批。v0.8.0 额外保留未核对或未结的旧批次。重要文件请独立备份。

[English home](../../README.md) · [中文首页](../../README.zh-CN.md)
