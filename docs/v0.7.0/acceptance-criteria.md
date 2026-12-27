# 验收边界

|主题|通过条件|
|---|---|
|分割|不少于一个实际本地模型与旧实现同集比较，真实标注与合成异常分开，包含失败样例、成本和授权。|
|照片|真实猫、狗、复杂背景、长毛及透明输入，保存重启可见，原件完整，手工编辑与恢复可回退。|
|行为|内置分层、照片和画作安全适配，能打断、跳过和降低动态。|
|搬运|真实授权和业务事件驱动跑、捡、抱、送、批量、成功和反向恢复，缺坐标有明确降级。|
|可靠性|冲突、占用、替换、跨卷、中断、日志、恢复及重启回归，视觉错误不影响执行。|
|传播|授权素材，真窗口操作，15 秒 GIF、完整视频、图集、双语首页，实机验证独立列明。|
|交付|离线便携包、SHA-256、ASAR 和 EXE 测试、实测报告，未发布或未获证据的内容不能标完成。|

## 0.7.0 证据索引

以下沿用需求的条目顺序。编号合并表示这些条目使用同一组证据。运行范围和未覆盖的平台见[交付报告](final-report.md)，完整复现命令见[测试报告](test-report.md)。

### P0

|编号|功能|本次核验|
|---|---|---|
|01|实拍与获取|[94 张宠物图像和场景](vision-evaluation.md)，[清单与复现命令](../../eval/pet-cutout/README.md)。未将私人照片作为输入。|
|02–03|旧实现、可运行模型|[旧实现](cutout-baseline.md)与 [U²-NetP](cutout-benchmark.md) 在同一组 70 张测试图上比较。实测本机 CPU。|
|04–05|真实导入、透明度和完整性|[实拍 E2E](../../scripts/photo-e2e.js)和[边界输入](edge.json)。核对原图摘要、透明通道和 400 × 400 输出。完整度仍因输入而异，见[反例](cutout-bad-cases.md)。|
|06–07|擦除、补回、保存与重启|[边界场景](../../scripts/edge-photo-e2e.js)和[验收记录](verification.json)。方向、框选、笔画撤销、名称、尺寸和锚点均做独立检查。|
|08–10|原创猫、手绘与照片|[行为与分层](animation-design.md)和[动作截图](motion-review.jpg)。照片和画作保持原貌，复用轨迹和道具。|
|11–14|跑近、捡起、携带、放下|[便携版正向六帧](portable-move.png) · [路线动图](../media/pet-carrying-files.gif)。位置来自模拟桌面。Windows 已验隐藏窗样式，可见 Shell 仍待测。|
|15–17|批量、成功和撤回|[推车](../media/batch-organization.gif) · [撤回六帧](portable-undo.png) · [反向动图](../media/undo.gif)。成功动画以实际结果为准。|
|18|与业务同步|[回执转换](../../src/main/carry-events.js)和[异常回归](../../scripts/carry-e2e.js)。移动记录先提交，再显示代表路线。未凭动画改动日志。|
|19|自动录制|[录制说明](../../scripts/demo/README.md)及[验证数据](demo-validation.json)。使用隔离目录、实际应用操作、模拟坐标。|
|20–22|首页、完整视频、真实照片创建|[15 秒 GIF](../media/hero.gif) · [47 秒 MP4](../media/demo.mp4) · [照片到桌宠](../media/photo-to-pet.gif)。完成[画面复查和修正](demo-review.md)。|
|23|双语首页|[英文](../../README.md) · [中文](../../README.zh-CN.md) · [本地桌面宽度](readme-en-light.png) · [本地手机宽度](readme-zh-mobile.png)。未发布至网站。|
|24|文件安全|[回归测试报告](test-report.md)含临时目录真实移动、Windows 文件锁、冲突、重启与恢复。跨卷用 EXDEV 注入。仍缺物理双卷和独立 Shell 实测。|
|25|Windows 包|[启动、模型、移动和恢复记录](verification.json)。Windows 11 x64 便携包、解压目录、ASAR 均测试。未签名，缺 Windows 10 与干净镜像验证。|

### P1

|编号|功能|本次核验|
|---|---|---|
|01–02|推车、擦汗和负重|[分镜与持续时间](animation-design.md) · [批量搬运](../media/batch-organization.gif)。大件后仰、减速，完成时擦汗。|
|03–05|命名、档案、握点|[本机形象档案](../../src/main/companion.js)按日志去重。历史搬运和现存归档分开。重启后读取自定义名称、大小与道具位置。|
|06|主动交互|[桌宠响应](../../src/renderer/pet/pet.js)接受点击、拖动和松开。气泡和降低动效可独立控制。|
|07|Windows 实机演示|**阻塞**。没有独立可见的 Windows Shell。已准备[实机录制脚本](../../scripts/demo/windows-live-demo.ps1)，共享的操作脚本经源码与 ASAR 演练，未录制用户桌面。|
|08|社交分享图|[1280 × 640 本地成品](../media/social-preview.png)。未修改仓库设置。|
|09|新旧视觉对比|[82 组逐图观察](visual-notes.md)及[对照图](cutout-benchmark.md)。未进行真人评分。|
