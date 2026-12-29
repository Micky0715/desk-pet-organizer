# TidyPet v0.8.0 · 让你家的毛孩子来上班

还是你家那张脸，多了两只搬文件的小短爪。选一张宠物照片，或者画一只小猫，先在「样例体验」里试试整理和撤回。

[下载便携版 · Portable EXE](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-portable-x64.exe) · [Windows ZIP](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-windows-x64.zip) · [SHA-256](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/SHA256SUMS.txt) · [产品演示 · Demo](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-demo.mp4) · [Windows 实录 · Live demo](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-windows-live.mp4)

## 下载与校验

面向 Windows 10 / 11 x64，应用界面为简体中文。无需安装 Node.js、Python 或模型，也无需账号、API Key、独立显卡或联网。

|下载文件|适合|
|---|---|
|`TidyPet-0.8.0-portable-x64.exe`|推荐初次试用。直接打开，启动时会临时解压，较慢的磁盘可能需要一分多钟|
|`TidyPet-0.8.0-windows-x64.zip`|日常使用。完整解压到新文件夹，打开其中的 `TidyPet.exe`。请保留其余文件|
|`*.sha256` 与 `SHA256SUMS.txt`|前者对应同名文件，后者同时列出两个包的 SHA-256|

**应用没有数字签名。** Windows 可能显示安全提示。请核对仓库、文件名和摘要。如有不符请停止运行。可在下载目录的 PowerShell 中使用文末的校验命令。

## 这次更新了什么

- **照片变桌宠**。JPG、JPEG、PNG 在本机处理。U²-NetP 去除背景，约 1.36 MB 的头部模型建议选框和身体，动画由卡通身体承担。可以调整头框、毛色和配饰，或切换为全身贴纸。只有自己标记双眼并开启表情叠层才显示眼部表情。
- **画一只，随时改**。画板增加分层填色，按 G 使用油漆桶。面板中的「更换形象」直接打开编辑器。照片工程保留原片和蒙版，便于重做。
- **先看建议，再决定**。选桌面或一个文件夹，只整理顶层散文件。可以集中归到「桌宠整理」，也可以逐个确认主题。真实移动成功后才显示搬运。大批量时用推车演示其中几趟，可以跳过动画。
- **恢复原样**。从整理记录撤回，重启后仍能用。文件与图标分别核验，遇到同名、占用或修改会保留现场并说明原因。修复高缩放下的拖动偏移和 Windows 11 透明处挡住点击的问题，改进密集桌面的图标还原。
- **本机数据**。照片处理、文档读取和中英文 OCR 均在本机进行。照片工程可能含原始拍摄信息，历史记录可能含路径与文字片段。请妥善保管本地资料。

## 从 v0.5.0 更新

先从托盘退出旧版，备份重要文件及应用数据。同一个 Windows 用户打开新包，保留原配置目录。ZIP 请解压到新目录。旧记录缺少完整凭据时，请先检查原位置和归档位置，再确认身份、单独撤回。不要删除历史记录来解决冲突。

## 仍有这些限制

多宠、侧脸、遮挡、深色或复杂背景可能需要重框和修补。非宠物照片也可能产生建议。Windows 自动排列、显示器或缩放变化、新图标占位可能阻止完整恢复。重新登录时 Windows 也可能再次排布图标。不能可靠定位时仅在桌宠附近演示。虚拟双屏测试不能覆盖所有物理显示器组合，未验证 OneDrive 同步冲突。请另行备份重要资料。

## English

**Your pet’s face, tiny paws and a desktop to tidy.** This release targets Windows 10 and 11 on x64 PCs. The interface is in Simplified Chinese.

- Import a JPG, JPEG or PNG. U²-NetP removes the background on your PC. A 1.36 MB head detector suggests a crop and an animated cartoon body. Pick a cat, dog or plush body, add a scarf, edit the mask or switch back to a full-body sticker. Eye expressions are opt-in.
- Draw on transparent layers, fill a closed outline with G and reopen saved pets from the panel. Editable photo projects retain the original image and masks on this computer.
- Preview loose files on the desktop or in one folder. Adjust a destination, leave uncertain files in place and confirm before moving. Short trips and cart animations replay successful moves. Skip or reduce motion whenever you want.
- Undo a batch from history, even after a restart. Files and icon positions are checked separately. Changed, locked or conflicting files are left for review. This release fixes dragging at high DPI and clicks blocked by transparent pixels on Windows 11. It also improves recovery on crowded desktops.

**Choose the portable EXE for a first try.** It extracts on every launch. On a slow drive this can take over a minute. For repeated use, extract the full Windows ZIP once and open `TidyPet.exe` from that folder. No developer tools, GPU, account or online service are required. Photo processing, document reading and English and Chinese OCR run locally.

**Upgrading from v0.5.0** — Quit from the tray and back up your files and application data. Keep the same Windows profile and use a fresh folder for the program. Inspect both paths before acknowledging any older record that lacks identity information. Undo is a separate step.

**Limitations** — Check the crop on dark, crowded or partly hidden pets. Even a non-pet image can get a suggestion. Automatic arrangement, a changed display setup or occupied cells can prevent exact desktop restoration. Windows may move icons again when you sign in. Unavailable coordinates trigger a nearby animation. Testing used virtual displays. Physical combinations and OneDrive sync conflicts remain unverified. Photo metadata, paths and short snippets can remain in local data. Keep separate backups.

**Unsigned build.** Windows may display a warning. Check the repository and compare SHA-256 with the matching sidecar or `SHA256SUMS.txt`. Stop if they differ.

## 构建与摘要 · Build and checksums

[e5a52c3](https://github.com/Micky0715/desk-pet-organizer/commit/e5a52c30d86108c4cae2918ed9e4a39ee0da05bf) · [Windows checks](https://github.com/Micky0715/desk-pet-organizer/actions/runs/52168800104)

```text
880344ab7c3a99885757db1efa84196e8f124f20a3fd95df3aff471bf5c6749f  TidyPet-0.8.0-portable-x64.exe
e3ac6153f0bffc3be725af14d731a2b3b4e45ff09c84fd9ef7008655c9078ddf  TidyPet-0.8.0-windows-x64.zip
```

## PowerShell · SHA-256

Download the matching `.sha256` alongside the package. To check the ZIP, change the filename in the first line. 把同名校验文件放在下载包旁边。验证 ZIP 时，把第一行换成 ZIP 文件名。

```powershell
$file = 'TidyPet-0.8.0-portable-x64.exe'
$expected = ((Get-Content -LiteralPath "$file.sha256" -Raw).Trim() -split '\s+')[0]
if ($expected -notmatch '^[a-fA-F0-9]{64}$' -or $expected -ne (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash) { throw 'SHA-256 mismatch' }
'Checksum matched'
```

[使用帮助 · Guide](https://github.com/Micky0715/desk-pet-organizer/blob/main/docs/guide/quick-start.md) · [撤回说明 · Recovery](https://github.com/Micky0715/desk-pet-organizer/blob/main/docs/guide/recovery.md) · [许可 · Third-party notices](https://github.com/Micky0715/desk-pet-organizer/blob/main/THIRD_PARTY_NOTICES.md) · [反馈 · Report an issue](https://github.com/Micky0715/desk-pet-organizer/issues/new/choose)

公开反馈前请移除照片、姓名和私人路径。Please remove photos, names and private paths from public bug reports.
