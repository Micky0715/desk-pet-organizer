# Draw to Life · 验收记录

**TidyPet v0.9.0** · [Windows 构建源码](https://github.com/Micky0715/desk-pet-organizer/commit/dbaac30637a3a14c0e7d968e76a576b93c5f6697) · [实机记录](windows-live-validation.md) · [视频与署名](media.md) · [升级说明](release-notes.md)

This report distinguishes code tests, isolated Electron scenarios, interactive Windows guests and editorial checks. The EXE and ZIP came from the linked source commit. Documentation and video production changes do not change the shipped app. The stable download remains available during preview.

## 构建与测试口径

在独立工作副本执行 `npm ci`，编译原生图标助手，再构建 x64 便携版和完整 ZIP。主机为 Windows x64，内部版本 26200，Node.js 24.16.0，Electron 45.4.1。没有在个人桌面试移文件。测试数量按各自口径报告，重复运行单测只计一套。

| 范围 | 命令 | 结果 |
| --- | --- | --- |
| 单元与文件系统用例 | `npm test`，通过 `test:all` 调用 | 238 通过，0 失败、取消或跳过。打包后重跑同一组源码单测 |
| 源码场景 | `npm run test:all` | 15 组隔离 Electron 场景通过，0 组失败 |
| 打包场景 | `npm run test:all -- --packed` | 15 组隔离场景通过，0 组失败 |
| 启动、样例与模型 | `npm run test:portable -- --both` | 2/2。独立 EXE 全程 47.646 秒，解包目录 7.512 秒，含临时资料、样例和退出。两次都恢复 6 个样例文件并按字节核对。另检查照片分割、头部候选、形象库和两种形象的 24 项动作 |
| 搬运与窗口 | `npm run test:carry -- --packed --native-window` | 检查 Windows 窗口的分层、穿透、焦点和层级。用 12 个文件检查正向和反向回放。8 类中断后均恢复，失败的移动没有送达反馈 |
| 占用、跨卷和中断 | `node scripts/check-volumes.js --local` 和 `--emulate --packed` | 真实 Windows 共享冲突阻止移动与撤回，释放占用后能重试。模拟跨卷错误后核对两份文件，重启并处理重名后恢复 2/2。原文件被占用时保留两份待复核。此项跨卷为模拟 |
| 主题归档 | `npm run eval` | 同一组 328 个合成样本，给出 210 个匹配，符合标准答案 210 个，118 个留待判断。含 12 个冲突样本。执行恢复检查的 328 个文件全部返回。不能据此推算个人桌面准确率 |
| 历史媒体 | `npm run demo:validate -- --archived` | 检查存档元数据和哈希。新版本另行录制与验收 |
| 包内容 | `npm run dist`、`npm run dist:zip`、`npm run dist:size` | 复核 111 个文件、1,062 个 ASAR 条目、220 个 ZIP 条目，异常路径 0。对包和校验文件重新独立计算 SHA-256 |

15 组分别为 sample、scan、scope、pet、appearance、draw、photo、buddy、carry、topics、layout、legacy-layout、story、recovery、viewport。[手绘集成测试](../../scripts/draw-e2e.js)的七组断言计在 draw 内。集成场景使用隔离资料和桌面替身，部分创建真实窗口。屏幕观察另在 Windows 10 19045 与 Windows 11 26100 的交互式 VMware 桌面上执行，完整配置和失败复测见[实机记录](windows-live-validation.md)。

## 验收状态

**IMPLEMENTED** 表示已写入构建。**TESTED** 表示已执行相应测试。**WINDOWS_VERIFIED** 表示在真实 Windows 图形会话中操作过。**RECORDED** 表示保留了实际画面。**RENDERED** 表示完成编码。**VISUALLY_REVIEWED** 表示查看过对应成品并检查了内容。**RELEASE_READY** 表示发布准备完成，正式发布需要另行授权。**BLOCKED** 用于明确的外部阻塞。

## 产品体验

| 检查 | 状态 | 证据与边界 |
| --- | --- | --- |
| 自由手绘 | IMPLEMENTED · TESTED · WINDOWS_VERIFIED | 真实画板绘制猫、饭团、三眼怪、火柴人和土豆。另试透明空白、单点、细线、粗线、极端比例、边缘及不相连图案。空白禁用生成 |
| 点击后苏醒 | WINDOWS_VERIFIED · RECORDED | 按钮立即反馈。画稿仍在编辑器内时出现轻微摆动。准备窗口时间单独计量 |
| 蓄力和起跳 | WINDOWS_VERIFIED · RECORDED | 身体压低，底边基本固定，再向上伸展 |
| 越过边框 | WINDOWS_VERIFIED · RECORDED | 全屏采集同时包含编辑器、边框和 Explorer。同一帧能看到轮廓一部分在窗口内、一部分在外 |
| 没有明显瞬移 | VISUALLY_REVIEWED | 逐段看起点、转向、最高点和着地点。显示器改变时验证中止或重新选位 |
| 没有分身 | WINDOWS_VERIFIED · VISUALLY_REVIEWED | 观察画布、动画层及活动窗口。普通绘画时侧栏预览单列 |
| 没有明显闪屏 | WINDOWS_VERIFIED · VISUALLY_REVIEWED | 早期包曾在落地时出现约 22 ms 空隙，修正了可见帧交接。最终包 Windows 10 两轮和 Windows 11 一轮各 20 次，60/60 落地可操作，5,840 个轮廓样本未检出缺失或分离。采样间隙和长帧见实机记录 |
| 保留笔迹 | TESTED · WINDOWS_VERIFIED | 比较两层画布、透明导出和落地效果。保存全部边距。旧版单层 PNG 可作为副本编辑，撤销栈只在当前编辑会话内有效 |
| 落地重量感 | VISUALLY_REVIEWED | 接触阴影、压扁、两个递减回弹，接着左右观察，出现问号和心形提示 |
| 继续互动 | WINDOWS_VERIFIED | 呼吸和轻微左右移动。按下、拖动、松手，点击唤回面板。连续测试逐次核对松手位置 |
| 参与整理 | WINDOWS_VERIFIED · RECORDED | 五个形象分别回放真实 PDF 移动、四张图片同车和撤回。单独验证失败项目没有成功反馈 |
| 文件与图标 | TESTED · WINDOWS_VERIFIED | Windows 10 完整录制 16 次，累计 80 次移动及 80 次返回。Windows 11 更改一项去向、跳过一项、跨包重启后撤回，42/42 个图标坐标一致。整理后手动挪过的图标可在记录页再次确认完整恢复。已有目录的修改时间可能改变 |
| 重启与升级 | WINDOWS_VERIFIED | v0.8.0 便携版历史由 v0.9.0 ZIP 撤回，旧图保留。切换 v0.9.0 EXE 后核对画稿、透明图、位置和 92% 大小，重启后再次恢复 34 个文件 |

[几何测试](../../test/draw-to-life.test.js)涵盖四种分辨率、五种缩放、边缘、任务栏和负坐标。全组合属于计算测试。实际会话测试的具体组合独立记录。手绘集成用例还包括双击、保存后取消、载入失败、移动窗口、失焦、切换显示器、浮层消失和退出重开。开始文件操作后拒绝更换形象。可选回放中止不改变已完成的文件记录。详见[搬运集成测试](../../scripts/carry-e2e.js)和[分层绘制测试](../../test/trip-planes.test.js)。

## 视频体验

| 检查 | 状态 | 复核方法 |
| --- | --- | --- |
| 前两秒 | RECORDED · VISUALLY_REVIEWED | 两条竖屏看得到光标和两条新腿，横屏从画轮廓开始 |
| 前六秒 | VISUALLY_REVIEWED | 主片、超短和横屏分别在约 4.43、3.67、5.50 秒跨越窗口 |
| 连续性 | TESTED · VISUALLY_REVIEWED | 三条主跳跃各自引用同一个连续实录区段，从点击前开始原速推进，逐帧对照原始时间 |
| 手机尺寸 | VISUALLY_REVIEWED | 窄屏观看尺寸复核纵向画面、文字和窗口边线，另在原尺寸查看压低、腾空和着地。未做实体手机和平台二次压缩测试 |
| 字幕 | TESTED · VISUALLY_REVIEWED | 主跳跃轮廓与字幕位置逐帧比较，另看问号、光标、文件、小车和落点 |
| 大小 | VISUALLY_REVIEWED | 两条竖屏跨窗时最窄手绘轮廓约 158 输出像素。互动和搬运段拉近 |
| 原创角色 | RECORDED · RENDERED | 主片、横屏出现五个形象，短片出现三个。依次上桌 |
| 搬运 | VISUALLY_REVIEWED | 下蹲、流汗、搬运和推车对准目标，横屏还有确认与撤回 |
| 同步 | TESTED · VISUALLY_REVIEWED | 按压扁、腾空、触地和弹起设置音效，试听最终 AAC。响度、峰值见[剪辑说明](media.md) |
| 解码和停顿 | TESTED · VISUALLY_REVIEWED | 三条宣传片合计 2,100 帧。有声和静音各做全解码，空白候选 0。复查横屏第 817–842 帧的勾选停顿、字幕和光标 |
| 隐私 | VISUALLY_REVIEWED | 隔离会话、授权橘猫照片和合成测试文件。排除有通知的片段，复查账号、路径和无关窗口 |
| 播放 | TESTED | H.264、yuv420p，音效版 AAC 双声道。确认画幅、时长和帧数，静音版没有音轨，各对画面流摘要一致 |
| 观看导出 | VISUALLY_REVIEWED | 查看连续跨窗、完整叙事、窄屏取样、无声版和 GIF。回看五份完整操作的起跳、互动、搬运和结果画面。逐帧检查与抽样范围见[素材记录](media.md) |

## GitHub 展示

[English](../../README.md) · [简体中文](../../README.zh-CN.md) · [发布文案](social-media-copy.md)

在[公开源码预览](https://github.com/Micky0715/desk-pet-organizer/commit/117a4f6f1302564071cb7009f54aa7a5a575173e)和 GitHub 线上页面进行复核。[Windows CI](https://github.com/Micky0715/desk-pet-organizer/actions/runs/52959873660) 的 22 个步骤全部成功，包括构建、ZIP 完整性、两个包的样例启动、图标恢复、跨窗交接和回放中断。下列数值针对该次预览，导航文案在复查后缩短。

| 检查 | 状态 | 证据 |
| --- | --- | --- |
| 首屏 | VISUALLY_REVIEWED | 在 GitHub README 正文顶部检查标题、Windows 下载按钮、40 秒演示和手绘动图。仓库根页面在 README 上方还有 GitHub 自带的文件列表 |
| 自由创作 | VISUALLY_REVIEWED | 三张动图并排展示画板、起跳、着地，另有五个透明形象。链接指向已启用的 Issues |
| 真实照片 | VISUALLY_REVIEWED | 橘猫原图和本地抠图并排，后续为真实头部、围巾、挥爪和上桌，保留[照片署名](media.md) |
| 整理与撤回 | VISUALLY_REVIEWED | 预览、确认、成功移动回放、恢复与结果，附冲突说明和恢复指南 |
| 下载入口 | TESTED | 首屏 EXE 链接指向公开 v0.8.0。用 `npm run docs:check -- --online` 比对 7 项公开附件的长度和摘要。再加 `--probe-artifacts` 检查二进制文件头、三份校验文件。下载演示 MP4 并对比完整哈希 |
| 动图 | TESTED · VISUALLY_REVIEWED | 6 张 GIF 全部解码，检查延时、色差、画面和循环。线上 4 种语言与宽度组合各加载 12 张图。每组还连续观察主图约 12 秒，均有多帧不同的成像 |
| 中英文 | TESTED · VISUALLY_REVIEWED | 两份首页各有 50 个链接或图片目标，逐段核查功能、操作、预览与稳定版区别，链接集合按语言对应 |
| 实际排版 | TESTED · VISUALLY_REVIEWED | 线上 Chrome 162 无登录窗口，宽度 1366 和 390 px。正文宽度与滚动宽度相同。发现英文页的中文切换链接断行后缩短文案并加入换行检测。本地 Marked 和 cmark-gfm 共 16 种语言、宽度与明暗组合 |
| 功能口径 | VISUALLY_REVIEWED | 仅一只活动桌宠。明确说明起跳是 v0.9.0 功能。按规则预览，确认后移动，成功后回放。没有宣传自主决策或无条件恢复 |

**RELEASE_READY · 候选包**。记录的是上述构建、实测与展示结果。便携版与 ZIP 未签名。物理多屏、真实手机和外部用户的观看意愿仍需后续验证。正式发布与下载入口切换单独进行。
