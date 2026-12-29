# TidyPet v0.8.0 交付报告

[Windows 下载与发布说明](https://github.com/Micky0715/desk-pet-organizer/releases/tag/v0.8.0) · [使用指南](../../guide/quick-start.md) · [如何撤回](../../guide/recovery.md) · [验证标准](acceptance-criteria.md)

应用是中文界面，面向 Windows 10 和 11 x64。首次体验推荐下载单文件 EXE。每天使用可把 ZIP 解压到新文件夹，之后直接打开其中的 TidyPet.exe。无需另装开发工具、下载模型或注册账号。两个版本均未签名。Windows 可能弹出提示，请先对照发布页核对摘要。

## 发布文件与来源

构建提交为 [`e5a52c30d86108c4cae2918ed9e4a39ee0da05bf`](https://github.com/Micky0715/desk-pet-organizer/commit/e5a52c30d86108c4cae2918ed9e4a39ee0da05bf)。带注释的标签 [v0.8.0](https://github.com/Micky0715/desk-pet-organizer/tree/v0.8.0) 指向这个提交。GitHub 首页、演示、下载核对和报告在发布后另行提交。没有为更新文档重新构建程序。

|下载|字节|SHA-256|
|---|---:|---|
|[TidyPet-0.8.0-portable-x64.exe](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-portable-x64.exe)|131,407,335|`880344ab7c3a99885757db1efa84196e8f124f20a3fd95df3aff471bf5c6749f`|
|[TidyPet-0.8.0-windows-x64.zip](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-windows-x64.zip)|194,627,374|`e3ac6153f0bffc3be725af14d731a2b3b4e45ff09c84fd9ef7008655c9078ddf`|

[EXE 校验文件](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-portable-x64.exe.sha256) · [ZIP 校验文件](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-windows-x64.zip.sha256) · [SHA256SUMS.txt](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/SHA256SUMS.txt) · [七份发布附件的字节数与摘要](assets.json) · [第三方许可](../../../THIRD_PARTY_NOTICES.md)

## 这次改了什么

CODE_IMPLEMENTED · [开工基线](baseline.md) · [设计与失效处理](SDD.md) · [应用代码差异](https://github.com/Micky0715/desk-pet-organizer/compare/666d69cfc3eae4cdc43bed78aa96d8436aa62f34...e5a52c30d86108c4cae2918ed9e4a39ee0da05bf)

- **文件与撤回**　按 Windows 已知文件夹定位桌面，复查源文件、目标目录和历史记录的身份。跨卷复制后验证摘要并保留时间。已存在的目标、后来出现的文件和证据不足的副本留给用户处理。文件恢复和图标恢复分别显示结果。
- **桌面图标**　提取实际网格、屏幕与原始位置。处理布局溢出、重叠和 Explorer 列表延迟。撤回时保留被新对象占用的格子，允许只重试位置。不会自行关掉系统的自动排列。
- **桌宠和输入**　按实际缩放换算物理坐标，修复反复拖动时的位置偏移。仅身体和操作气泡接收点击。全屏时收起，切走应用后释放跨桌面动画层。可在确认时勾选移动后最小化面板。
- **照片和动作**　收窄头部边缘，按毛色调整明暗和颈部衔接，区分猫、狗、通用身体的步幅和尾巴。调整拿文件、重物下压、推车握持、放下与返程。按文件类型加载图标，取不到时回退到类别图。改进身体类别建议和人工检查提示。继续保留原照片、透明贴纸、可选表情以及手绘分层填色。
- **构建和验证**　补齐 CPU 推理所需的运行库，缩减语言资源和 OCR 冗余，增加自解压提示、许可检查、逐项对包、性能采样、离线照片评测、真实 Shell 清单比对及录像验证。更新双语指南、故障排查和发布材料。

## 画面变化

VISUALLY_REVIEWED · [三档比例与动作审查](visual-review.md) · [照片署名](../../v0.7.0/photo-credits.md)

![同一动作下橘猫、边牧、黑猫的旧版和新版轮廓及握持姿势](poses.png)

左为起点，右为本轮，使用相同照片和姿态。70∶30 仍为默认。65∶35 的腿部动作更明显，75∶25 的头部更大，部分道具容易被遮住。真实五官不做强制改绘。手绘与全身贴纸保留原画，用户可调节拿取点。

## Windows 上的真实操作

CLEAN_WINDOWS_VERIFIED · PACKAGED_VERIFIED · WINDOWS_VISIBLE_WINDOW_VERIFIED · WINDOWS_EXPLORER_VERIFIED

在 VMware Workstation 的两个隔离 Windows x64 系统中操作实际 Explorer。Windows 10 企业评估版 22H2（19045），Windows 11 企业评估版 LTSC（26100）。普通本地用户，4 个虚拟处理器，分别为 2.5 GiB 和 4 GiB 内存。无网卡、无宿主共享目录，应用测试不依赖 Node.js、Python、编译工具或联网下载模型。输入全为可解析的合成资料与附署名的示例照片。检查步骤、失败记录和修复见[完整 Windows 记录](windows-validation.md)。

|这次发布的程序|实测结果|
|---|---|
|Windows 11 · 便携 EXE|从下载目录启动，54.535 秒出现可见应用窗口。在本机导入橘猫 JPG，创建戴围巾的桌宠，实际拖动、绘图并填色。照片原片摘要一致，3 个蒙版引用存在|
|Windows 11 · 解压版|含中文和空格的路径。保留手绘形象和照片工程。切换为贴纸，再切回大头小身。样例先归档 6 份，待确认 3 份，手选报价单去向后恢复 7 份，12 份样例文件均与原版相同|
|Windows 10 · 由 v0.5.0 升级|非管理员中文用户名，下载目录下解压，原手绘小猫仍在使用。读出旧记录的 6 份归档和 3 份待确认，实际撤回 6 份。逐项核验 12 份样例和手绘图|
|Windows 10 · 便携 EXE|干净普通用户，重定向到另一块 NTFS 卷。另做 6 轮[独立逐项复核](windows10-recordings.json)。实录中两次启动等待 45.075 和 42.887 秒。人工改一项并保留一项，移动 35 份，完全退出后重开撤回。独立比对 42 份文件和 43 个图标全部一致|

![Windows 11 本机照片与建议头框](win11-photo.png)

![用画笔和油漆桶完成的桌宠](win11-drawing.png)

### 文件和图标各自核验

WINDOWS_ICON_RESTORE_VERIFIED

- Windows 11 每种布局都做了正常归档、应用重启后撤回、占用及重名、仅排图标四项检查。[16 组逐项结果](windows11.json)包含一次按类型排列时 Explorer 刷新超时。该次归档成功，程序提示图标未排齐，撤回 42/42。另做两轮均排好 8 个图标，撤回完整。保持原位时仅排图标按钮禁用，未产生移动。
- 另一次系统在搬运回放中关机。保留磁盘重启后，先核对桌面的 34 份移动和 8 份未动，再打开应用，从记录撤回。42 份文件的路径、大小、时间、SHA-256 及 42 个图标的位置与屏幕全部相同。
- Windows 10 开发阶段还验证了布局溢出、同名占位、目标替换、跨卷及中断恢复。溢出场景最终实测 159/159。原位置被占用时有一次只匹配到 40/43，程序正确保留冲突项并报告部分恢复。上述压力场景并未逐项在最终便携版重复。

![同一 Windows 11 桌面整理前后](before-after.png)

![撤回后按原快照放回的图标](win11-restored.png)

### 鼠标、键盘与动画

WINDOWS_MOUSE_PASSTHROUGH_VERIFIED

首份候选在 Windows 11 遮挡透明处，停止发布。修复版在桌宠窗口的 304 个位置中有 52 个命中实际形象，其余通过。归档和撤回期间分别测 351 个点，拦截 0 次。原窗口中央 19 和 24 次检查无拦截。实际点击、右键菜单、切换窗口和在记事本中边拖桌宠边输入均通过。详见[输入测量](windows11-input.json)与[记事本画面](win11-keyboard.png)。

搬运发生在文件移动成功后。Windows 11 的归档与返程观察到大约 8.5 秒的跨桌面动画，底层图标可点击，切到编辑器后整屏动画层消失。批量演示只选择代表性行程。支持跳过。角色动作不会替代文件系统确认。

![在实际桌面选中推车下面的图标](win11-cart.png)

### 显示范围

Windows 10 的真实虚拟显示设备覆盖 1366×768、1920×1080、2560×1440、3840×2160，缩放 100%、125%、150%、175%。测试双屏左右互换、负坐标、混合 DPI、跨屏拖动、不同任务栏方向、断开与重新连接。漂移修复后，175% 来回拖动回到原点，混合缩放的落点误差每轴最多 1 个物理像素。详见[测试组合](windows-validation.md)。

PHYSICAL_MULTI_MONITOR_VERIFIED 未取得。物理多屏为 NOT_TESTED。

## 照片与模型

REAL_PHOTO_TESTED · [评测方法、样本和失败案例](model-review.md)

|样本|原版|本轮|说明|
|---|---:|---:|---|
|76 张回归图|59|63|身体类别正确数，参与了开发|
|独立组中 148 张单宠|116|118|通用身体计入分母|
|补充组中 160 张单宠|133|139|7 张改对，1 张改错|
|Oxford 测试 381 张|91.60%|93.18%|固定阈值下的猫狗二分类|
|70 张自动分割|36|36|同一门槛下的通过数|

两个 ONNX 文件保持原样。改进来自推理逻辑。头框平均 IoU 仍为 74.60%，分割 IoU 为 0.78970。黑色毛发、遮挡、多人多宠和小目标仍可能需要重新选框或补回。80 张无宠物图均有建议框，其中 67 张触发检查提醒。程序不能可靠判断是否存在宠物。

## 启动与资源

[性能测量和包内各组件](performance-review.md)列出了主程序、语言资源、原生库、模型、OCR 和文档解析的体积。单文件 EXE 从 142,871,637 降至 131,407,335 字节，ZIP 从 222,055,534 降至 194,627,374 字节。解压后从 499,034,544 降至 438,967,551 字节。首次打开单文件版要临时解压，较慢的磁盘可能需要一分多钟。

离屏 30 分钟测量的平均 CPU 从 0.565% 变为 0.509%，进程组合计工作集均值从 141 MiB 变为 136 MiB。单次扫描和 OCR 峰值分别升至 380 MiB、487 MiB。20 次连续导入峰值 1,179 MiB，模型退出、保存并离开编辑器后为 363 MiB。1,000 份临时文件归档和撤回各耗时约 151 秒和 98 秒。虚拟桌面的动画计时、导出帧率和实际来宾显示流畅度分开记录。

## 自动化与打包

UNIT_TESTED · E2E_TESTED · SIMULATED_DESKTOP_VERIFIED · PACKAGED_VERIFIED

[Windows CI](https://github.com/Micky0715/desk-pet-organizer/actions/runs/52168800104) 21 个步骤成功。在单独检出中执行 npm ci、原生编译、228 项单测、14 组 Electron 界面场景。构建后再次执行全套单测和加载 ASAR 的 14 组界面场景。便携 EXE 和目录 EXE 各自独立启动，验证离线模型和 OCR。模拟录制验证 33 份移动与撤回、2 份留在原地，41 个模拟图标匹配。实机结果另列。见[回归清单](automated.md)。

## 演示和图片

DEMO_RECORDED · VISUALLY_REVIEWED

[完整体验 · 59.83 秒](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-demo.mp4) · [Windows 10 实录 · 115.13 秒](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.8.0/TidyPet-0.8.0-windows-live.mp4) · [片段索引、时间轴和照片许可](media.md)

![橘猫合成、画板填色与整理](hero.gif)

[四组照片对比](photos.png) · [绘画和填色](draw.gif) · [推车](cart.gif) · [检查说明](demo-storyboard.md)

三份独立竖屏文件交给维护者本地保存，均为 1080×1920 H.264、30 fps、无音轨。未发布到任何社交网站。以后分享时请带上原片署名和许可。

|文件|秒|SHA-256|
|---|---:|---|
|TidyPet-0.8.0-photo-vertical.mp4|28.20|`29377c4972ce4adfaa1aec53862e1f14562eab3c1e8f9779630518ecd9eb2d38`|
|TidyPet-0.8.0-work-vertical.mp4|28.23|`bfa8f1750dafcc31977ec4076a79edf165b68325715b8fb628fce3d4f55cb4fb`|
|TidyPet-0.8.0-tech-vertical.mp4|29.77|`274fe0fcdf322f0a67c9be4349051541734d5f561d072cc41f0e786b36fcf193`|

## 公开发布与下载

RELEASE_DRAFTED · RELEASE_PUBLISHED · PUBLIC_DOWNLOAD_VERIFIED

于 2026-12-29 17:43:37 UTC 将[正式版](https://github.com/Micky0715/desk-pet-organizer/releases/tag/v0.8.0)设为最新版本。在未登录状态下分别查询标签与最新版本，两者均返回发布编号 502772363。直接访问全部七个公开下载链接，均成功取回文件。便携版、解压版、三份校验文件和两支视频的大小、SHA-256 都与上传前及 GitHub 服务端一致。两个应用包还与独立检出的原始构建逐一核对。应用包没有重新构建。

发布前在独立目录检查两种语言的首页和相对链接，分别测试 375 与 1012 像素宽度、浅色与深色显示。在线页面和公开下载副本的桌面操作正在复核。

## 适用边界与下一步

- **物理显示器与同步盘**　NOT_TESTED。本次有虚拟双屏和模拟坐标证据，物理多屏与 OneDrive 同步冲突均未实测。下一步在有授权的多屏电脑与专用同步账户上验证热插拔、唤醒和离线文件。
- **恢复原样**　仅在文件和图标两边都复核通过时，才可把该批次视作完整恢复。自动排列、屏幕配置改变、图标原位被占用，或文件被后来修改、替换、锁定，都可能阻止完整恢复。先检查整理记录中的具体原因。排除冲突后可单独重试图标。保留独立备份。
- **照片与隐私**　清晰正脸更适合自动框选。低对比度和复杂场景允许重框、擦除和补回。原片、透明结果、名称、文件路径与部分归档依据保存在本机。不要把应用数据目录或包含隐私的日志直接发给他人。
- **动画与性能**　跨桌面搬运取决于可用的 Shell 坐标和前台状态。演出只反映已完成的操作。全屏、切走窗口、动画关闭或加载超时可导致缩短、原地演示或直接结束。优先保证工作不中断。下一步持续检查低内存设备的启动、推理与渲染进程退出。
