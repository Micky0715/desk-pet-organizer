# TidyPet 0.7.0 · 本地验证记录

执行环境为 Windows 11 x64 10.0.26200、Node 24.16.0、Electron 45.4.1。下列命令在仓库根目录运行，PowerShell 可将 `npm` 写为 `npm.cmd`。所有文件移动均使用专用临时目录和新生成的文件。未以当前登录用户的桌面做试验。此前 0.6.1 的样例、图标恢复和文件校验用例全部保留。

## 1. 开发起点、依赖和模型

|命令|检查内容与实际结果|
|---|---|
|`npm run test:all`，改动前|0.6.1 通过 138 项单测和 11 组 Electron 场景。保留原工作区与旧版本产物。|
|`npm ci --offline --no-audit --no-fund`|新建含中文和空格的临时路径，使用已有 npm 缓存及 `ONNXRUNTIME_NODE_INSTALL=skip`，安装 311 个包。首次开发环境安装仍需取得依赖。|
|`npm run build:layout -- --force`|独立源码副本通过 MSVC 编译。该步骤本身不读取或写入 Shell。|
|`python -X utf8 eval/pet-cutout/prepare.py --download`|在算法评测前核对来源、许可、图像及分割标注。冻结 82 张，开发 12 张，独立测试 70 张。|
|`python -X utf8 eval/pet-cutout/supplement.py --download --edge`|补充实拍和边界图像，授权信息在[评测说明](../../eval/pet-cutout/README.md)。这些缓存不进源码包。|
|`node eval/pet-cutout/run-eval.js baseline`|使用原颜色算法完成 82 张。独立测试 IoU 0.516，边界 F1 0.212。|
|`node eval/pet-cutout/run-eval.js u2netp --development`|先跑 12 张开发图，检查输入、前景与失败模式。|
|`node eval/pet-cutout/run-eval.js u2netp`|实测 82 张。独立测试 IoU 0.790，边界 F1 0.627。详见[对照表](cutout-benchmark.md)。|
|`node eval/pet-cutout/extra-eval.js`、`node eval/pet-cutout/edge-eval.js`|[额外组](extra.json)与[边界组](edge.json)和主分数分开。验证原生 Alpha、手机 EXIF、超大图缩放、无宠物负例和低画质衍生图。|
|`node eval/pet-cutout/boards.js`|抽出 12 例实拍对照，包含缺失主体和背景粘连。|
|`node eval/pet-cutout/review.js`|核对原图编号、尺寸、顺序与分组，生成 14 页对照。逐页检查并记录[82 条观察](visual-notes.md)。核实 CSV 为 164 行、14 列，只有编号和方法预填。表格和全量对照图均未纳入源码。|
|`node eval/pet-cutout/allocator-bench.js`、`node eval/pet-cutout/run-eval.js u2netp --verify`|4 组内存设置对比。最终配置 82 张 PNG 与原预测逐字节一致。先运行普通版产生对照文件。|
|`npm run test:vision`|15/15 通过。格式与头部限制、透明度、8 个方向、软边、损坏或伪装输入、选择竞争、取消、超时、进程回收和无模型或缺少本机库时的备用处理。|
|`node --test test/carry.test.js test/actor.test.js test/portable.test.js`|17/17 通过。移动回执、重定向、边界、姿态、道具、记录与便携包自检的负例。|

## 2. 文件恢复与 Windows

- `npm run eval` 沿用项目的 v0.5.0 / v0.6.0 文件分类比较，未改变分类器。共 328 份合成输入。当前规则给出 210 个去向，固定标签下 210 个匹配，建议覆盖率 64.02%。移动和撤回试验包含人工决定的项目，共 328/328，覆盖 12 次同名冲突。这组数字不能外推至用户文件。
- `node scripts/check-volumes.js --local` 用 Windows `CreateFileW` 创建真实的独占删除限制。占用时移动与撤回保留原件，解锁并重载记录后可重试。
- `node scripts/check-volumes.js --emulate` 和 `node node_modules/electron/cli.js scripts/check-volumes.js --emulate --packed` 在源码和打包代码上通过。仅在重命名时返回模拟跨卷错误 `EXDEV`。两份文件经过实际复制、哈希核对与安全移除。保护同名文件后分两次撤回 2/2。持锁使删除无法执行时，原件与副本都保留，重载记录后仍要求复核。
- `node scripts/check-volumes.js --drive=D` 的专用目录创建返回 `EPERM`，第二个卷无法写入。未更改权限。**真实双卷验证未完成**。脚本须使用有写入许可的独立测试卷。
- `npm run demo:windows` 的前置检查通过。缺少隔离确认的 `npm run demo:windows -- -Record` 按预期拒绝录制。脚本和[安全说明](../../scripts/demo/README.md)仅用于专门的空白实验账户。Windows 原生交互与录像未验收。

## 3. 性能与媒体

|命令|结果|
|---|---|
|`npm run benchmark`|完成调度调整前后两轮 30 分钟驻留，各 181 个采样点。每轮 300 步水平拖动的垂直偏移均为零。10 次面板开闭和预览、监听、OCR 与目录完整性检查通过。|
|`node scripts/residence-chart.js`|根据两次测量生成[驻留曲线](residence.png)。逐分钟复算加权 CPU，核对 362 个点的进程、窗口和目录通知，以及所有相邻点之间的绘制增量。|
|`npm run benchmark:extra` 的 photos、overlays、folders 分项和 `npm run benchmark:compare`|连续 20 张、30 次切换、10 次动画窗、100/1000 项整理与撤回、卸载及工作集对照见[性能实测](performance-report.md)。|
|`npm run benchmark:extra -- --case=overlays`|调整 Windows 调度后单独重跑 10 次动画窗，帧率中位数 60.10 FPS。见[最终采样](perf-overlays-final.json)。|
|`npm run demo:record`|实际应用在临时目录创建两种自定义形象、采集 66 个画笔画面、按授权执行 33 项，2 项留在原位，记录 142 个事件，撤回后的内容与 41 个模拟坐标全部一致。|
|`npm run demo:export`、`npm run demo:validate`|导出 14 项，核对 47 秒 MP4、15 秒首页 GIF 和五个局部 GIF 的哈希、格式与时长。检查[录制证据](demo-validation.json)及[视觉复核](demo-review.md)。|
|`npm run demo:review`|生成 16 秒动作回归片和[截图表](motion-review.jpg)。已抽帧查看。|
|`npm run brand`、`node scripts/notices.js --write`|生成品牌素材、含真实猫狗的自动去背景图和第三方声明，50 个生产依赖的许可元数据均可读。|
|`npm run docs:check -- --online`|两版 README 各 43 个链接目标，11 个唯一公开地址。通过 GitHub 的现有 Release 清单核对下载和校验文件。|
|`npm run docs:preview`、`npm run docs:preview -- --cmark`|2 种渲染器 × 2 种语言 × 2 种宽度 × 2 种主题。修复 375px 流程图溢出、链接断行。16 组最终检查通过。|

开发中首次在没有本地录制会话的干净副本执行媒体校验时，帧率参数缺失。修复后明确验证 H.264 的 30 FPS，并核对归档的每项媒体属性。可用 `npm run demo:validate -- --archived` 单独复查这个分支。

第 1 节所述的独立源码副本更新后，`npm run docs:check` 和 `npm run demo:validate -- --archived` 均通过。验证 1,410 帧 MP4、225 帧首页 GIF 和五段动图。此处复用了开发机的编译器与缓存，未验证无开发环境的空白镜像。

## 4. 负载下的窗口启动

在多项验证并发时出现便携包 300 秒超时。停止并发后，源码和 ASAR 都曾在第一个创建窗口的 45 秒等待中超时。单独复跑时，便携版已经创建样例目录，但记录没有移动项。隐藏的 PDF 渲染进程处于 Idle 优先级，主线程在 Ready 等待，约一分钟只累计 0.08 秒 CPU 时间。此时还没调用照片模型。

诊断时只把隔离测试的渲染进程调回普通优先级，样例立即写入归档记录。解压目录中的同一版也有相同现象。两次诊断均需干预，不作为交付验收。保留本地诊断包和时间记录。这个过程能解释本次渲染阻塞，不足以断言其他慢启动都只有同一原因。

Windows 入口增加[调度保护](architecture.md)，沿用窗口的隔离和权限。单测同时运行的文件数限制为 3，保留所有用例。渲染器超时、崩溃和关闭时，后续任务不等待已失效的窗口。先补测试观察缺少模块，再实现独立队列。执行 `node --test test/pdf-renderer.test.js` 3/3 通过。源码 `node node_modules/electron/cli.js scripts/sample-e2e.js --quiet` 自动启动并在 10.3 秒内完成该轮整理，6 项自动，3 项待定，确认 1 项后 7/7 恢复，文件树与原件逐字节一致。10.3 秒仅表示应用内归档耗时。

## 5. 端到端验收

`npm run test:all` 和 `npm run test:all -- --packed` 先运行工作树单测，再串行运行下列 13 组 Electron 场景。第二条命令改用 `win-unpacked/resources/app.asar` 的应用代码。独立 exe 自检见下一节。可查看[精简的验证数据](verification.json)，其中没有用户路径或照片原件。

|场景脚本名|确认的行为|
|---|---|
|sample|首次形象确认后直接进入面板。样例 6+3、选定报价单的去向、撤回取消、正式撤回、历史数 7、退出样例。|
|scan|没有文字层的 PDF 通过真实渲染和本机 OCR。|
|scope|指定目录、预览、确认和不同位置的记录隔离。|
|pet|拖动、边界与位置保存。|
|appearance|默认形象、画笔、橡皮擦、撤销、JPG、裁切、透明 PNG、窄窗口。|
|photo|六张授权实拍和透明输入，保存 400 × 400 PNG，检查原件摘要。拖动、搬运 3 个临时文件时退出，重启核实“奶盖”、尺寸 84、道具锚点、形象摘要、删除与撤回。|
|carry|12 个临时文件，真实移动和撤回。观察单件、推车、送达、取消、降级及错误反馈。|
|topics|主题归档、用户选择、同名和已有文件夹保护。|
|layout|模拟 Shell 的排列与撤回，保留跳过项。重试 93/94 到 94/94，重启与单独排序后均恢复到 94/94。|
|legacy-layout|读取旧版记录、只读检查、取消、确认修复。89 个原件不变。坐标匹配从 35/186 到 186/186。|
|story|独立配置中的完整用户路径、重新打开和回退。|
|recovery|复制检查点后进程退出，重启验证。|
|viewport|1366 × 768、1920 × 1080、2560 × 1440 与 100%、125%、150% 组合。检查首页、同意框、主题、形象、画板和词表。|

- `npm run test:all` 的 176 个单测与 13 个源码场景均通过。单测 48.97 秒，无跳过。
- `npm run test:all -- --packed` 的同一套 176 个工作区单测与 13 个 ASAR 场景也通过。单测 35.66 秒，无跳过。此轮还核对了分配给测试的临时根目录在成功后自动释放。
- `npm run test:edge-photos` 与 `npm run test:edge-photos -- --packed` 验证原始透明照片、手机 EXIF 方向 6、限定范围重试与连续撤销。边界图像需预先按授权步骤准备。
- `npm run test:carry -- --native-window` 与 `npm run test:carry -- --native-window --packed` 观察隐藏窗口内的前进动作分别 567 帧和 587 帧。仅查询自有 HWND，扩展样式 `0x8280020`，包含分层、穿透和不激活位，没有置顶位。窗口不可见且未获焦点。使用窗口自身一个像素的读取保持测试刷新。真实桌面点击、焦点变化与物理屏幕刷新未验证。

### 动画故障与恢复

|注入条件|结果与证据边界|
|---|---|
|文件已移动时关闭应用、强制结束 Overlay 渲染器、强制结束桌宠渲染器|进程重启仍可从日志撤回。结束动画不会重放文件操作。桌宠渲染器能重新加载。|
|文件执行期间外部改写、部分失败、复核标志或布局警告|已变更的文件得到保护。核对 PARTIAL_SUCCESS 与无庆祝标志。另有启动后无就绪回执的测试，确认只在附近播放一次，12 项均恢复。|
|中途拖动、切换角色、关闭动画或切换前台|在测试窗口中打断对应状态，核对返回 UI 与文件树。前台变化由测试提供，未抢占用户窗口。|
|重复提交、快速确认和撤回、延迟、缺失与乱序事件|原授权只可使用一次，拒绝互斥操作。动画按日志去重和核对数量，1000 项只选择至多三组路线。|
|位置变化、目标目录刷新延迟、负坐标、DPI 变化、拔屏|使用可控坐标和事件。途中更新朝向，清理旧绘制区域，跨屏或显示条件改变时退回附近或停止。屏幕顶行、满框照片足迹和推车转向有边界回归。|

相关检查见 [carry.test.js](../../test/carry.test.js)、[recovery.test.js](../../test/recovery.test.js)、[carry-e2e.js](../../scripts/carry-e2e.js) 和 [photo-e2e.js](../../scripts/photo-e2e.js)。

`npm run demo:windows -- -Rehearse` 与 `node node_modules/electron/cli.js scripts/demo/windows-rehearsal.js --packed` 均使用原生录像脚本的点击、确认、散布位置、重名保护和还原代码。修正窗口加载与接受路线的时序差，撤回必须等到第二条反向路线。两轮各 33 项移动和 33 项恢复，41 个模拟坐标及所有内容摘要一致。录像器未启动。


## 6. Windows x64 包与启动实测

`npm run dist` 本地构建，发布选项为 `never`。没有签名证书。最终程序大小 141,431,536 字节，SHA-256 为 `a3617899bfa03e1559575add7ba80f666bf415d1b6acfae8cfb856ef4ee33a94`。核对了 1,188 个 ASAR 条目，逐字节检查了 89 个应用、样例和资源文件。另比对本机图标助手、权重、运行库、Node 绑定与许可文本。排除了录制工具、评测缓存、其他架构和当前 CPU 路径不需要的 DirectML.dll、dxcompiler.dll。

`npm run test:portable -- --both` 在空白配置下先运行单文件程序，再运行完整解压目录里的 TidyPet.exe。没有手动干预。两次都要求应用自己在隔离目录中写出成功标志，并验回日志、透明 PNG 和恢复的原始文件。未等到标志、模型回退或者离开可用范围都会使检查失败。

|第一轮自检|启动到测试配置|配置创建至写入通过标志|进程退出总耗时|
|---|---:|---:|---:|
|便携包|36.195 s|6.016 s|45.558 s|
|解压版|0.639 s|7.747 s|8.593 s|

第一列包含启动器、便携包解压与应用初始化的一部分。最后一列从启动开始计算，包含退出清理。测试模式不显示首页，不能把这些时间当作首屏时延。单次运行不能说明所有机器的分布。

两种入口均实际运行 U²-NetP。786,432 像素中，测试标记 519,762 个透明像素，232,933 个实色像素。验回 400 × 400 形象。样例 6 个归档、3 个待定、6 个自动项撤回，另有模拟桌面上的一个真实文件完成预览、执行、撤回和原文核对。人工确认另由上面的 sample UI 场景执行。

以下每行均从程序内实际持久化的结果取一条路线，调用正式绘制模块截取运行、捡起、携带、放下、送达和返回 6 个时间点。程序检查像素、透明度、每帧摘要和道具释放。这些图片只证明绘制和方向，不含 Explorer 画面。

![便携程序正向搬运](portable-move.png)

![便携程序撤回](portable-undo.png)
