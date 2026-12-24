# TidyPet 桌宠整理助手

Windows 10 / 11 x64 · v0.5.0 · 中文 / [English](#english) · [MIT](LICENSE)

**[下载 Windows 便携版](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.5.0/TidyPet-0.5.0-portable-x64.exe)** · [SHA-256 校验文件](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.5.0/TidyPet-0.5.0-portable-x64.exe.sha256) · [版本说明](https://github.com/Micky0715/desk-pet-organizer/releases/tag/v0.5.0)

画一只桌宠，或用自己的照片创建角色。选择桌面或任意文件夹，按类型或主题预览文件去向，确认后再移动。不满意时可整批撤回，桌面图标也会尝试回到原来的位置。文档读取和中英文 OCR 都在本机完成，无需账号或 API Key。

**想先试试？** 点面板左下角的「样例体验」，用内置文件走一遍归档、人工确认和「恢复原样」。样例不会移动你的文件或调整真实桌面图标。

## 第一次试用

1. 直接运行下载的 `TidyPet-0.5.0-portable-x64.exe`。此版本未签名，可用上方校验文件核对下载内容。首次使用选好角色后点「让它上桌」，原窗口会直接进入整理面板。升级前右键旧桌宠或托盘图标选择「退出」。开发版和便携版共用本机配置。
2. 面板关闭后，点任务栏托盘图标或桌宠都能重新打开。点「我的桌面」使用 Windows 返回的桌面路径，或点「选择文件夹…」指定来源。左下角「样例体验」只处理独立的演示文件。
3. 在「整理预览」上方选择归档方式。默认「集中归档」会把已选文件按类型和规则放进「桌宠整理」或你之前选好的归档目录。选择「按主题归档」可在桌面或所选文件夹下直接创建主题目录。预览不会移动文件或创建目录。
4. 在「可归档」中核对文件名、目标目录和分类依据。悬停可看完整路径。想先试一个文件，可以取消全选再勾选它。输入筛选词后，点「仅选筛选结果」才能排除筛选外已勾选的文件。
5. 在「我的桌面」中点「对比预览」，可看勾选文件归档前后的预计分布。点击「整理选中 N 个」，核对目录数量和图标排列方式，再点「确认移动」。遇到歧义或读取失败时，文件留在原处。可在「待确认」中选去向或保留原位。
6. 不满意时点「恢复原样」，或在同一整理位置的「整理记录」中点「恢复这批」。点开批次明细中的文件名可查看原路径、目标路径和识别依据。重启后仍可撤回。

## 在面板更换形象

- 点面板左上角的「更换形象」。在「我的形象」里选择团子猫或之前用过的形象，也可以点「画一只」或「导入照片」。
- 在右侧切换动作看预览。点击「应用形象」后，面板头像和桌宠会一起更新。点「取消」或按 Esc 保留当前形象。换形象不会清空文件勾选、搜索或未保存的规则。
- 手绘支持画笔、橡皮、颜色和粗细。按 Ctrl+Z 撤销。JPG 和 PNG 在本机处理，透明 PNG 保留透明背景。
- 应用过的自定义形象以 PNG 保存在 `%APPDATA%\TidyPet\pets`。新版会识别旧版的 `pet.png`，换新形象时保留旧图。备份时请同时保存该文件夹和 `settings.json`。

![在整理面板中手绘桌宠，右侧实时预览，右下角应用形象](docs/appearance.png)

## 按主题归档

1. 选择「按主题归档」。程序在本机查看当前层文件的名称、文档标题、表头或有限正文。共同项目编号、明确标注的项目名、文件名前缀和关键词都能提供线索。图片和扫描件的文字识别需在「整理选项」中另行勾选，识别耗时取决于文件数量和大小。
2. 建议至少包含两个相关文件，初始均未勾选。可直接改主题名，展开看依据，整组勾选或只选几个。点「添加文件」或「自定义主题」能把未分组文件和其他组内文件加入该主题。每个文件只会有一个去向。
3. 点击「核对主题」查看将创建的文件夹和每组的文件。例如，桌面上的 `预算.csv` 与 `会议总结.txt` 都提及项目编号 A102，可以勾选并改名为「项目 A102」，确认后两份文件都在桌面的「项目 A102」内。已有同名目录需要单独同意，同名文件会提前显示改名结果。点「返回预览」可继续调整。
4. 只有点「确认归档」才会执行。未勾选的文件留在原处。主题选择仅适用于本批，下次默认集中归档。撤回时会移除本批新建且仍为空的主题目录，已有目录和后来加入的文件保留。

## 拖动和找回桌宠

按住桌宠拖动，松开保存位置。用手绘线稿时，可以直接抓住角色中间的空白处，外围仍能点击桌面。不同 Windows 显示缩放下，窗口按固定尺寸移动，整只桌宠会留在当前屏幕的可用区域。显示器断开、工作区变化或重新启动时会检查位置。若找不到桌宠，点面板左下方或右键托盘菜单中的「找回桌宠」，它会回到主屏幕右下方。

## 桌面图标与恢复

点击「桌面图标」旁的当前排列方式或「整理选项」即可修改排列。「我的桌面」会记住上次的选择。自选文件夹和样例均不调整 Windows 桌面。只想填补空位，可单独点「只整理图标」并确认，本批不会归档文件，也能从记录撤回。

| 方式 | 排列效果 |
| --- | --- |
| 保留左侧 4 列（默认） | 前 4 列已有图标固定，后方图标补齐前 4 列中的空位，其余靠左排满。 |
| 全部靠左 | 按原来的列顺序，从左上角开始由上到下紧凑排列。 |
| 按类型排列 | 应用和快捷方式在前，再排文件夹、文档等。只改变图标位置。 |
| 保持原位 | 不重排其余图标。撤回时仍尝试将归档文件放回原坐标。 |

预览按当前勾选和预计新建的归档目录计算。实际排列使用 Windows 资源管理器完成移动后的网格，多显示器按各自的工作区排列。执行前保存本批原坐标，后续人工确认沿用同一份记录。撤回时先恢复文件，再恢复本批调整过的图标，读回核对并在记录中显示结果。

- 如果原位置被新图标占用、资源管理器未刷新或屏幕配置变了，先移开占位图标、等待刷新或恢复显示设置，再到「整理记录」点「重试图标恢复」。有多批记录时，先撤回较新的桌面排列。
- 若整理前已有图标重叠，预览和确认页会给出提示。腾出网格空间后会尝试分开重叠的图标。撤回时会核对每个坐标。若 Windows 已经把图标放回同一组网格且每格数量一致，会尝试恢复原来的排列。若原本共用一个位置的图标已经分开，会保留独立位置，优先恢复其余图标。实际核对数量见整理记录。
- Windows 开启「自动排列图标」或无法读取桌面时，会提示本批仅处理文件，不会自动修改系统设置。要自定义排列，请在 Windows 桌面右键菜单的「查看」中关闭「自动排列图标」再重新预览。
- 0.2 及更早版本没有保存图标坐标，旧批次仍可按记录恢复文件。图标快照只在本地保存位置、网格和标识摘要。

## 为什么有些图标没动？

- 只归档当前用户桌面或选定文件夹的顶层散文件。已有文件夹、公共桌面项目、链接、快捷方式、隐藏及系统文件和未完成下载不参与文件移动。打开「跳过」可核对原因。其中可见的桌面图标可按所选方式补位，原路径不变。
- 启用的明确规则优先。「按类型补充分类」只在没有命中规则时生效，覆盖常见文档、表格、图片、音视频、压缩包与安装包。可从「整理选项」关闭按类型补充分类。到「分类规则」点开一行即可编辑条件和目标。指向归档目录外的自动规则默认不勾选。
- 每个位置分别记住规则、目标目录、待确认项和历史。换位置后须重新预览。「最近使用」可切回原文件夹。再次启动时使用上次真实来源，样例不会替代真实桌面。
- 预览后新增的文件需重新预览。已变化、被占用或遇到新同名冲突的文件不会强行移动。预览时已有同名目标会显示新文件名，例如 `报告 (2).docx`。
- 每个来源最多保留 50 批记录。恢复针对本批的文件路径和文件名，包括手动确认的文件，以及本批记录的图标位置。已保存规则保留。冲突时会说明原因，可排除冲突后重试。
- 本地设置、识别依据片段、整理记录和样例保存在 `%APPDATA%\TidyPet`，不在便携包内部。请勿把个人资料存入可重置的样例目录。

## 开发和验证

在 Windows x64 上使用 Node.js 24 和 npm。编译图标组件需要 Visual Studio 2022 Build Tools 的「使用 C++ 的桌面开发」和 Windows 10/11 SDK。便携包已包含编译好的 x64 组件。开发和打包命令如下。

```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
npm.cmd ci
npm.cmd run build:layout
npm.cmd start
npm.cmd test
npm.cmd run test:scope
npm.cmd run test:sample
npm.cmd run test:layout -- --quiet
npm.cmd run test:topics -- --quiet
npm.cmd run test:pet
npm.cmd run test:appearance -- --quiet
npm.cmd run dist
```

- `test:scope` 使用模拟桌面、两个同名目录和独立归档目录。它替换原生文件夹选择框返回值，实际通过 Electron 面板操作临时文件，比较移动前后的目录和内容。
- `test:appearance` 验证面板内更换形象、旧版 PNG 保留、照片处理、手绘、取消、切换后保留文件选择和规则草稿，以及小窗口布局。
- `test:sample` 验证首次创建后直接进入面板、样例 OCR、人工改选去向与整批恢复。`test:layout` 通过两次独立 Electron 启动测试图标布局、归档、人工确认、退出重启和恢复，使用独立目录与模拟的 Windows 桌面接口。
- `test:topics` 在模拟桌面和自选目录内验证主题核对、改名、重分组、取消、使用已有目录、重名保护和撤回。`test:pet` 在真实 Electron 窗口上使用模拟鼠标坐标回放连续拖动，检查尺寸、边界、失焦、单击和找回。所有界面测试使用临时配置，可追加 `-- --quiet` 隐藏窗口或 `-- --packed` 读取构建后的 `dist/win-unpacked/resources/app.asar`。
- `node node_modules/electron/cli.js scripts/pet-visual.js` 是可见窗口实测。启动独立配置的红色线稿，在两分钟内按住中部空白处水平拖动约 80 像素并松开，脚本会核对窗口是否置顶、纵坐标是否保持不变及松手后是否稳定，然后退出。
- `scripts/live-layout-check.js` 是单独的 Windows 实机检查，不会在日常测试中执行。它只允许移动自己生成的临时测试文件及其图标。依赖真实桌面的测试限于已紧凑排列、无重叠、关闭自动排列且启用网格对齐的环境。
- 图标组件通过 [IFolderView](https://devblogs.microsoft.com/oldnewthing/20211122-00/?p=105948) 读取和设置图标坐标。执行写入前再次匹配桌面列表，整个流程不切换系统排序方式。需要使用本地已安装的同版本 Electron 时，可执行 `npm.cmd run dist -- --publish never --config.electronDist=node_modules/electron/dist`。
- 发行版运行 `--demo --quit` 会在系统临时目录新建独立配置，测试 OCR、模拟桌面移动与恢复，成功后写入 `TidyPet-demo-*/profile/demo-passed.json`。
- 本地打包默认不发布，未配置签名证书时生成未签名便携包。

交互参考 [DeskBox](https://github.com/Tianyu199509/DeskBox) 的整理预览与历史，以及 [organize](https://github.com/tfeldmann/organize) 对作用目录与模拟执行的区分。

## English

**[Download for Windows x64](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.5.0/TidyPet-0.5.0-portable-x64.exe)** · [SHA-256 checksum](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.5.0/TidyPet-0.5.0-portable-x64.exe.sha256) · [Release notes](https://github.com/Micky0715/desk-pet-organizer/releases/tag/v0.5.0)

The portable build runs on Windows 10 and 11 without installation. It is unsigned. Use the checksum above to verify the download.

TidyPet is a Windows x64 companion that sorts loose files in your Desktop or a folder you choose. Select a source, check the destination and preview individual moves. Only checked files move after confirmation. Uncertain items stay in place for review. Sample mode uses its own directories.

On first launch, choose a pet and select **让它上桌** to open the dashboard. Try **样例体验** in the lower left to file, review and undo sample moves without touching your desktop. Later, use **更换形象** in the upper left of any dashboard page. Pick a saved pet, draw one, or import a photo. Choose **应用形象** to apply it or press Esc to cancel. Applied designs stay in `%APPDATA%\TidyPet\pets` alongside any existing `pet.png`. File selections and unsaved rules remain intact.

The default mode files selected items into `桌宠整理` or your previously configured destination using rules and file types. Folders, shortcuts, hidden and system items are skipped for filing. Rules, pending items and history are scoped by source. Restore up to 50 recent batches per source from history. Conflicting or modified files are skipped.

Choose **按主题归档** to create topic folders directly in the source. Suggestions use local filenames and short document excerpts. OCR for images and scanned pages is optional. Select a group or individual files, edit the proposed name or create your own group. Review every destination before confirming. Reusing an existing folder requires explicit approval. Undo removes only newly created empty topic folders. The next batch defaults to centralized filing.

Drag the pet to move it within a display's work area. A fixed window size prevents downward drift at fractional Windows scale factors. **找回桌宠** in the panel or tray brings the pet back to the primary display.

Desktop mode pins icons in the first four columns by default, fills empty cells there and packs other icons to the left. You can also pack all columns, order by type, or leave other icons in place. Open **整理选项** to change classification and layout settings. Compare a preview before committing or choose an icons-only pass. Position snapshots persist across restarts. Undo restores files first, then repositions affected icons and verifies the result. New items blocking an original position are left untouched. Resolve conflicts and retry in History. Windows auto-arrange and pre-0.3 history only support file restoration. Sample and custom folders never rearrange desktop icons.

For development use Windows x64, Node.js 24, MSVC 2022 and the Windows SDK. Run `npm ci`, then `npm start`. Use `npm test` for unit tests. The isolated Electron tests are `npm run test:scope`, `npm run test:sample`, `npm run test:layout`, `npm run test:topics`, `npm run test:pet` and `npm run test:appearance`. Run `npm run dist` to build `dist/TidyPet-0.5.0-portable-x64.exe`.
