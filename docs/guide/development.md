# Windows development · 开发与验证

Use Windows x64, Node.js 24, npm, Visual Studio 2022 Build Tools with **Desktop development with C++**, and a Windows 10 or 11 SDK. Build Tools are for compiling the helper. A portable user does not need Node.js or Visual Studio. The Electron shell and encoder tools in this lockfile target Windows x64.

Windows x64 开发环境需 Node.js 24、npm、Visual Studio 2022 生成工具中的「使用 C++ 的桌面开发」和 Windows 10 / 11 SDK。便携版已包含编译后的图标组件。启动普通应用会使用本机设置，试验请用下方隔离测试。

## Run from source · 运行 v0.9.0 源码

在仓库根目录运行以下命令。请先退出已启动的旧版本。进入面板的「更换形象」→「大头萌宠」，选择内置橘猫即可预览。想看文件搬运效果，请用独立样例目录。

Quit any running version, then run these commands from the project root. Open **更换形象 → 大头萌宠** to try the kitten. Use the separate sample folder to watch it carry files.

```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
$env:ONNXRUNTIME_NODE_INSTALL = 'skip'
npm.cmd ci
npm.cmd run build:layout
npm.cmd start
```

To try Draw to Life, choose **画一只**, draw a visible stroke and click **让它活过来**. [Drawing and editing](custom-pets.md) · [Birth handoff](../v0.9.0/draw-to-life-design.md) · [Real Windows recording and frame checks](../../scripts/draw/README.md)

从源码启动后可以点「画一只」，画一笔再点「让它活过来」。正常启动会使用本机资料。请仅在专用 Windows 测试会话录制，先在虚拟机中准备测试文件。

## Verify a fresh checkout · 从全新检出开始验证

```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
$env:ONNXRUNTIME_NODE_INSTALL = 'skip' # Windows CPU binaries are bundled
npm.cmd ci
npm.cmd run build:layout
npm.cmd test
npm.cmd run eval
npm.cmd run test:all
npm.cmd run docs:check
npm.cmd run demo:validate
npm.cmd run dist
npm.cmd run dist:zip
npm.cmd run dist:size
npm.cmd run test:portable -- --both
npm.cmd run test:all -- --packed
```

Use `npm run benchmark -- --quick --buddy` for a short isolated run with the bundled kitten. For a full 30-minute idle sample omit `--quick`. The harness uses a temporary profile and offscreen character. Run timing tests separately when you need a quiet machine.

Electron fetches its binary on first use if it is missing. `npm run dist` also triggers that local dependency check after a fresh install. Run `npm start` for the normal app. The regular app and portable build share a profile. Quit the earlier version first. Use `npm run build:layout -- --force` for a clean MSVC compile.

`dist:zip` uses the already built `dist/v0.9.0/win-unpacked` tree. It checks for unexpected files, verifies the size and SHA-256 of every ZIP entry and produces both sidecars plus `SHA256SUMS.txt`. Keep `TidyPet.exe` with its resources. See [the v0.8.0 baseline checks](../v0.8.0/release/automated.md) and the [disposable Windows lab](../../scripts/windows-lab/README.md).

`dist:zip` 会使用 `dist` 刚生成的同一份程序。它逐项校验 ZIP，生成两份校验文件和汇总清单。`dist:size` 按类别统计实际分发文件。构建需要 Visual Studio 的 x64 发布版运行库及其分发许可。安装包会包含必需的原生库。

The full suite and executable checks each allocate a new temporary root. A successful run releases its own scratch files after validation. A failed run leaves its profile for diagnosis. Keep real user profiles outside these fixtures.

完整回归与便携包自检只回收各自新建的临时目录。遇到失败会保留现场。为避免同时运行多个 CPU 密集任务影响启动时间，请依次执行这些命令。

## What each check covers · 测试范围

| Command suffix after `npm run` | Scope · 范围 |
| --- | --- |
| `test:all` | Unit tests plus the isolated Electron scenarios below. No live icon writes. 单测和全部隔离界面场景。 |
| `test:behavior`, `test:preferences`, `test:recovery` | State and reminder policies, opt-in preferences and evidence, interrupted operations and rollback. 行为、提醒、偏好、归档证据与故障恢复。 |
| `test:sample`, `test:scope` | First run, real OCR, one corrected destination, two same-name temporary folders and scoped state. 样例与独立来源。 |
| `test:scan` | An image-only PDF and PNG, OCR off and on, a corrupt image and a valid follow-up. 纯图 PDF、PNG、OCR 开关和损坏图片后的继续识别。 |
| `test:recovery:ui` | Interrupt a verified copy, reopen the journal, review both files, protect a newly occupied name and retry. Add `-- --packed` for ASAR. 进程中断、重启复核双副本、同名保护和恢复重试。 |
| `test:draw` | Save, re-edit, interrupt, retry, quit and check one final actor. 隔离窗口测试双层画稿、起跳交接及取消。 |
| `test:pet`, `test:appearance` | Window drag, bounds and refocus, imported images, drawing, prior PNGs and draft retention. 拖动和形象切换。 |
| `test:buddy` | Two processes, six licensed photos, eye opt-in, all poses, switching, original recovery and undo. 实拍大头角色、草稿、重启与撤回。 |
| `test:buddy-frames -- --photos` | Check the 220 × 212 character surface at 100% size with two synthetic heads and four real pets. 两种模拟头型 2,880 帧和四只实拍宠物 5,760 帧，双向、三档比例。 |
| `demo:buddy` | Rebuild static comparisons, four individual loops, the 20-second motion clip and the bundled preview from six credited photos. 重建实拍比较及首屏示例。 |
| `test:vision`, `test:photos` | Image limits, orientation, masking, cancellation, CPU model, six licensed pictures, saving, switching and process restart. 图片校验、真实抠图、编辑与重启恢复。 |
| `test:carry` | Forward/reverse overlay, interruption, changed files, crash and local fallback in an isolated desktop fixture. 搬运与撤回、异常退出和降级。 |
| `test:carry -- --native-window` | On Windows x64, repeat with a hidden native HWND. Check `WS_EX_LAYERED`, `WS_EX_TRANSPARENT`, `WS_EX_NOACTIVATE` and absence of `WS_EX_TOPMOST`. 检查本程序隐藏动画窗的系统标志，仍使用模拟图标，无法证明可见窗口能透传真实鼠标。 |
| `test:layout`, `test:topics` | Simulated Shell positions across restarts. Topic changes, reuse, collision, cancellation and undo. 模拟图标与主题重分组。 |
| `test:all` includes `legacy-layout` | Exercise a v1 journal with an incomplete restore, cancel safely, and retry only the icons. 单独运行 `node node_modules/electron/cli.js scripts/legacy-layout-e2e.js` 可检查旧版图标记录。加 `--packed` 复测打包代码。 |
| `test:story`, `test:viewports` | Draw, observe, preview, confirm, restart, undo and compare bytes. Check logical viewport sizes at three scale factors. 全路径与布局边界。 |
| `eval` | Compare two classifiers on fixed synthetic collections. `node eval/run-eval.js --save` regenerates report data. 合成集回归。 |
| `brand`, `demo` | Rebuild the original logo, social artwork and icon, or [record and export the tour](../../scripts/demo/README.md). 重新生成品牌图或录制演示。 |
| `docs:check`, `docs:preview` | Verify bilingual links and local assets, then render a local GFM preview. `npm run docs:check -- --online` checks public URLs and release metadata without sending README text. 在线复查通过发布清单核对附件，避免触发下载。 |
| `benchmark` | Measure isolated workloads and 30 minutes of residence. `-- --quick` only tests the harness. 性能实测与快速自检。[目录失效回归](../v0.6.0/watch-root.md) |
| `benchmark:extra`, `benchmark:compare` | Photo, gallery, overlay and batch workloads. See [conditions and limitations](../v0.7.0/performance-report.md). 模型与动作负载。 |
| `demo:windows -- -Rehearse` | Exercise the native recording workflow on a simulated desktop, with real temporary files and no screen capture. 用临时目录演练实际录制脚本的界面操作，不读取日常桌面。 |
| `demo:validate` | Decode and verify the supplied reel and loops against their manifest. A local recording also checks the individual receipts. 检查成片，已有录制时复查业务记录。 |
| `dist`, `test:portable` | Build and hash the x64 executable locally, then launch it with `--demo --quit` and verify the isolated result. 打包并核对真实启动。 |

The Windows build runs electron-builder against the installed Electron with publication disabled. It writes `dist/TidyPet-0.9.0-portable-x64.exe` and its `.sha256`. The unpacked app lives in `dist/v0.9.0/win-unpacked`. `--packed` exercises that ASAR through the development Electron executable. The separate executable smoke test verifies the portable launcher itself. Its private temporary root contains `TidyPet-demo-*/profile/demo-passed.json` after success. Production packaging excludes test code, raw recordings and encoder binaries.

新增便携包默认只在本机生成。`--packed` 用开发环境的 Electron 加载打包后归档。`test:portable` 单独启动真正的便携程序，核对样例、OCR、模拟桌面、照片推理、搬运和恢复结果。使用 `-- --quiet` 隐藏原有界面测试窗口。缺少签名证书时生成未签名文件。

## Offline photos and media · 照片与演示

The build includes `models/u2netp/u2netp.onnx`, `models/pet-head/pet-head.onnx` and the Windows x64 CPU runtime. See the [head model and evaluation procedure](../../eval/pet-head/README.md). Keep [model, conversion and notice files](../v0.7.0/model-selection.md) with any redistributed build. The app never fetches weights. Tests in `test:all` use the six licensed images in the repository. The larger [evaluation set](../../eval/pet-cutout/README.md) is opt-in. Keep the locked split and check the data permissions before sharing any additional images.

便携包自带模型和运行库，普通安装和使用不需要下载评测数据。以下命令仅用于复核，在仓库根目录执行。前两条下载命令需要联网，授权与哈希校验失败时停止，保持原有划分。

```powershell
python -X utf8 eval/pet-cutout/prepare.py --download
python -X utf8 eval/pet-cutout/supplement.py --download --edge
node eval/pet-cutout/run-eval.js baseline
node eval/pet-cutout/run-eval.js u2netp
node eval/pet-cutout/run-eval.js u2netp --verify
npm.cmd run test:edge-photos
```

For an optional second GFM renderer, install `cmarkgfm` with `python -m pip install --target dist/doc-tools cmarkgfm`, then run `npm run docs:preview -- --cmark`. Cached badge images come from `npm run docs:check -- --online`. Rendering stays local and omits the GitHub site chrome.

## Windows locks and copies · 真锁与跨卷

`node scripts/check-volumes.js --local` uses a real Windows sharing lock. With `--emulate`, only the cross-volume rename error is injected. Copying, hashing, Windows locks, conflict handling, journal reload and retry use real temporary files. Run `node node_modules/electron/cli.js scripts/check-volumes.js --emulate --packed` to repeat against the built ASAR. These switches do not need a second volume.

`node scripts/check-volumes.js --drive=D` requires a second, writable fixed test volume. It creates a new, uniquely named test directory at that drive's root and two under the local TEMP directory. Only use an authorized test volume. Existing folders are never accepted as a destination. The test checks file digests before cleanup and refuses to remove unexpected files.

`--local` 验证真实占用，`--emulate` 仅模拟跨卷边界，`--drive=D` 才是跨卷实测。第三项会在第二个卷的根目录新建独立临时目录，仅在允许写入的测试卷使用，权限不足时不要修改系统权限。三者均不访问日常桌面。

## Boundaries · 执行边界

- The [design](../v0.6.0/SDD.md) describes the renderer, IPC, planner, separate execution gate and recovery. The native helper uses [IFolderView](https://devblogs.microsoft.com/oldnewthing/20211122-00/?p=105948) and validates the view before applying positions.
- `node node_modules/electron/cli.js scripts/pet-visual.js` is the optional visible drag check. Hold the center of the red outline, drag horizontally about 80 pixels and release within two minutes. It verifies the window and vertical drift.
- `scripts/live-layout-check.js` explicitly writes test icons on a **real** desktop. Only use it on a disposable authorized account or VM with a compact grid, no overlaps, grid snapping on and auto-arrange off. It is excluded from routine tests, CI and recording.
- Ordinary E2E scripts use independent temporary profiles and synthetic files. A simulated layout verifies planner and journal behavior. Explorer, physical monitors and real GPU composition require separate tests.

原生组件在写入前再次核对图标列表，不改变系统排序设置。`pet-visual.js` 是可见窗口拖动检查。`live-layout-check.js` 会在真实桌面放置测试项，仅限获准且可丢弃的测试账户或虚拟机。日常测试不会执行此脚本。模拟图标结果不代表已验证物理显示器和真实资源管理器。

Interaction references include [DeskBox](https://github.com/Tianyu199509/DeskBox) for preview and history, and [organize](https://github.com/tfeldmann/organize) for explicit scope and dry runs. The drawing and simulated desktop are original. [Photo credits](../v0.7.0/photo-credits.md) identify the licensed examples.

[v0.8.0 · 交付报告](../v0.8.0/release/final-report.md) · [v0.8.0 · 预览期基线](../v0.8.0/final-report.md) · [v0.8.0 · 取景与修正](../v0.8.0/field-check.md) · [v0.7.0 · 交付报告](../v0.7.0/final-report.md) · [v0.7.0 · 测试](../v0.7.0/test-report.md) · [v0.7.0 · 设计](../v0.7.0/SDD.md) · [v0.7.0 · 性能](../v0.7.0/performance-report.md) · [v0.6.1 · 图标恢复验证](../v0.6.1/restore-report.md) · [v0.6.0 · 本地验收报告](../v0.6.0/final-report.md) · [Performance · 性能实测](../v0.6.0/benchmark-report.md) · [English home](../../README.md) · [中文首页](../../README.zh-CN.md)
