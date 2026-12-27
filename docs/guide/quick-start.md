# Try TidyPet in one minute · 试一次可撤回的整理

## Source preview · 新版预览

For the v0.8.0 features in the film, [build this checkout](development.md) or use the corresponding local portable build. Open **大头萌宠 → 先用小橘猫试试**, try a wave and then apply. Try **样例体验** before touching personal files.

视频展示 v0.8.0。使用当前源码构建或本机对应便携版，点「大头萌宠 → 先用小橘猫试试」，预览挥爪再上桌。想练习整理和撤回，先打开「样例体验」。下方公开下载为旧版。

## Windows 10 / 11 x64

Download the [portable executable](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.5.0/TidyPet-0.5.0-portable-x64.exe) and its [checksum](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.5.0/TidyPet-0.5.0-portable-x64.exe.sha256) into the same directory. The public build is v0.5.0. It is unsigned. To compare both files, open PowerShell there and run the following. A matching checksum only confirms the bytes match that published file. If it differs, stop.

把 [v0.5.0 便携包](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.5.0/TidyPet-0.5.0-portable-x64.exe) 和 [校验文件](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.5.0/TidyPet-0.5.0-portable-x64.exe.sha256) 放在同一目录。在该目录打开 PowerShell 并运行以下命令。校验通过代表内容与发布的校验值一致。程序未签名，若值不同请停止使用。

```powershell
$file = 'TidyPet-0.5.0-portable-x64.exe'
$expected = ((Get-Content -LiteralPath "$file.sha256" -Raw).Trim() -split '\s+')[0]
if ($expected -ne (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash) { throw 'SHA-256 mismatch' }
'Checksum matched'
```

Close an older pet through the tray menu before opening the downloaded file. Source and portable builds share local settings by default. The app stays in the tray after you close its panel. Click the pet or tray icon to return. Choose **退出** to quit.

升级前右键旧桌宠或托盘图标选「退出」。源码版与便携版默认共用本机配置，建议先备份 [TidyPet 数据目录](recovery.md)。关闭面板后桌宠仍会运行，点桌宠或托盘图标即可回到面板。

## Try the sample · 样例体验

| Step | What to do | 在界面中操作 |
| --- | --- | --- |
| 1 | Choose the cat, draw one or import a photo. Enter the panel. | 选好形象，点「让它上桌」。 |
| 2 | Choose Sample at bottom left and run its nine-file batch. | 点左下角「样例体验」→「整理样例」，仅操作 9 份样例文件。 |
| 3 | Review the quote with two possible projects. Pick the second project and confirm. | 进入「待确认」，给报价单改选第二个项目，确认移动。 |
| 4 | Open the history, review the destination and undo the batch. | 打开「整理记录」查看去向，点「恢复这批」→「确认恢复」，也可从结果页点「恢复原样」。 |

In the tested clean sample, six files moved first and three needed review. Accepting the quote made seven restorable moves. The remaining two stayed at the source. Sample uses its own rules, directories and history. Resetting it through Settings replaces sample contents. Never put personal files there.

在实测的全新样例中，先归档 6 个，3 个待确认。手动确认报价单后可一起撤回 7 个，其余 2 个一直留在原处。样例在独立目录内运行，不改动真实图标。「设置 → 重置样例」会重新生成样例内容、规则和历史，请勿在此放入个人文件。

## Try one real file · 只试一个真实文件

Choose **选择文件夹…** and start with a scratch folder you own. Review the full source and destination. Deselect all suggestions and select one. Review the confirmation one last time. **我的桌面** uses the desktop reported by Windows, including redirected paths.

先点「选择文件夹…」，选择仅含测试副本的文件夹。核对完整来源和目标，取消全选再只选一个。点「整理选中 1 个」核对计划，最后才点「确认移动」。「我的桌面」使用 Windows 报告的桌面路径，支持重定向。

[File organization · 整理方式](file-organization.md) · [Undo · 恢复](recovery.md)

[English home](../../README.md) · [中文首页](../../README.zh-CN.md)
