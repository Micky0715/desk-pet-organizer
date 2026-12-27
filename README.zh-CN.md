<p align="center">
  <img src="docs/media/logo.png" width="88" alt="TidyPet">
</p>
<h1 align="center">TidyPet</h1>
<p align="center">
  <strong>还是你家那张脸，多了两只搬文件的小短爪。</strong><br>
  一张实拍变成桌宠，看它跑着把文件送进文件夹。不满意，整批撤回。
</p>
<p align="center">
  <img alt="Windows 10 / 11 x64" src="https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-427789">
  <img alt="Free and open source" src="https://img.shields.io/badge/Free-open%20source-39735c">
  <img alt="Local-first" src="https://img.shields.io/badge/Local--first-26604e">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/github/license/Micky0715/desk-pet-organizer"></a>
  <a href="https://github.com/Micky0715/desk-pet-organizer/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Micky0715/desk-pet-organizer"></a>
  <a href="https://github.com/Micky0715/desk-pet-organizer/releases"><img alt="Total downloads" src="https://img.shields.io/github/downloads/Micky0715/desk-pet-organizer/total"></a>
</p>
<p align="center">
  <strong><a href="docs/guide/development.md">v0.8.0 源码体验</a></strong> · <a href="https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.5.0/TidyPet-0.5.0-portable-x64.exe">下载 Windows v0.5.0</a><br>
  <a href="README.md">English</a> · <a href="#快速开始">快速开始</a> · <a href="docs/media/demo.mp4">47 秒完整演示</a>
</p>
<p align="center">
  <img src="docs/media/hero.gif" width="960" alt="宠物实拍在本机抠图后变成戴围巾的大头萌宠，跳进模拟桌面并抱着文件跑">
</p>

**v0.8.0 源码预览** · 演示里的猫和文件操作都是真的，桌面环境为模拟。[已发布的 v0.5.0](https://github.com/Micky0715/desk-pet-organizer/releases/tag/v0.5.0) 使用旧版编辑器。想体验大头萌宠和画板填充，可以[从当前源码运行](docs/guide/development.md)。

## 让你家的毛孩子来上班

打开「大头萌宠」，先用内置小橘猫试试。应用在本机抠图、定位头部、提取毛色。看看耳朵有没有框全，再给它系条小围巾，选「抱文件跑」就能看到它伸爪接住文件。可以随时调框，也可以改选猫咪、狗狗或通用萌宠身体。

![四只猫狗的原片、透明贴纸和真实大头卡通身体并排展示](docs/v0.8.0/motion.png)

[看四组实拍动作对比 · 20 秒](docs/v0.8.0/motion.mp4) · [单只宠物动图](docs/v0.8.0/comparisons.md) · [对比三种头身比](docs/v0.8.0/ratios.png) · [看六张自动取景与修正结果](docs/v0.8.0/automatic.png)

- **大头萌宠** · 跑动转身时，脸上的花纹保持原来的左右位置。想试试眨眼、困倦和害羞，可以手动标记两只眼睛，再勾选[「表情叠层」](docs/v0.8.0/expressions.png)。
- **全身贴纸** · 保留整只宠物的轮廓。擦掉多余背景，补回误删的爪子，随时可调回「初次抠图」。
- **画一只** · 透明画板上只画一张，就能走动、侧身、搬文件。

[照片变桌宠](docs/media/photo-to-pet.gif) · [编辑器截图](docs/media/buddy-editor.png) · [实拍署名](docs/v0.7.0/photo-credits.md) · [抠图评测](docs/v0.7.0/cutout-benchmark.md) · [头部识别评测](docs/v0.8.0/model.md)

## 画一只自己的桌宠

按 **B** 画出闭合轮廓，选颜色后按 **G**，点击内部即可[填色](docs/media/paint-bucket.png)。线稿和底色分层，按 **E** 擦除，**Ctrl+Z** 撤销。面板中的「更换形象」可以直接打开[形象库](docs/media/pet-gallery.png)，也能继续编辑已保存的照片。

![画出小猫的轮廓，用填充桶上色，再跳到桌面](docs/media/draw-to-pet.gif)

## 看它帮你搬文件

![小猫跑向文件，捡起、搬运、推车，再把文件送进文件夹](docs/media/pet-carrying-files.gif)

桌宠根据实际整理记录表演搬运。[文件很多时](docs/media/batch-organization.gif)，它会挑几趟用小推车送。动画随时可以跳过。读不到资源管理器的图标坐标时，它会在身边演示。

## 桌面收拾好了

![模拟桌面上同一批文件整理前后](docs/media/before-after.png)

这次桌面上有 35 个散文件，33 个进了 8 个文件夹，两份线索不足的笔记留在原处。原来的简历保留，新归档的同名简历改成了 `Resume (2).pdf`。

## 想回到整理前？

![撤回后，文件回到整理前的位置](docs/media/undo.gif)

重启后也可以从[整理记录撤回](docs/guide/recovery.md)。已改动、被占用或有同名冲突的文件会跳过，等你核对。整理系统桌面时还可以选择[恢复图标位置](docs/guide/desktop-layout.md)。显示器变化、位置被占用或 Windows 自动排列都可能妨碍完整恢复。跨桌面的原生动画仍待隔离 Windows 环境验证。

## 照片和文件留在本机

照片处理、文档摘要和可选的中英文 OCR 都在电脑上运行。两个模型都随包提供。应用照片形象时，会在本机保存一份原片副本和可编辑的蒙版，原片可能带有拍摄地点等元数据。移动前由你确认整理范围和去向。本地历史可能包含路径和少量内容片段。

## 快速开始

1. 按[校验说明](docs/guide/quick-start.md)核对已发布的 [SHA-256](https://github.com/Micky0715/desk-pet-organizer/releases/download/v0.5.0/TidyPet-0.5.0-portable-x64.exe.sha256)，打开便携版。
2. 在 v0.8.0 中打开「大头萌宠」，点「先用小橘猫试试」，或选择手绘与全身贴纸，再点「让它上桌」。
3. 打开「样例体验」，整理样例，再到「待确认」给报价单选一个项目。
4. 点「恢复原样」。建议先用测试文件夹练一次，再整理自己的桌面。

## 功能一览

| 想做什么 | 可以自己选 |
| --- | --- |
| [创建桌宠](docs/guide/custom-pets.md) | 手绘、JPG/PNG、透明图片、大小与落点 |
| [指定整理范围](docs/guide/file-organization.md) | 桌面或一个文件夹，只看顶层散文件 |
| [核对建议](docs/media/topic-preview.png) | 默认集中到「桌宠整理」按类型存放，也可确认主题后直接在原目录建文件夹 |
| 安静工作 | 气泡、走动、提醒、减少动态效果和搬运速度 |

## 它是怎么工作的

导入照片后，应用建议头框和身体，形象由你决定。文件整理另有预览和确认。只有移动成功才会触发搬运，跳过动画仍能从记录撤回。

## 常见问题

**免费吗？** 免费，无需账号或 API Key。

**需要联网或独立显卡吗？** 不需要。支持 Windows 10/11 x64，使用 CPU 运行，图片不会上传。

**哪些照片能用？** 支持 JPG、JPEG、PNG。背景复杂时，可以框选主体后重试、手动修补，或保留原图。

**文件能找回来吗？** 打开对应位置的整理记录，恢复该批文件并核对跳过项。重要文件请另行备份。

**怎么退出？** 右键托盘图标，选择「退出」。只关闭面板时桌宠会继续陪你。

**为什么 Windows 会提示风险？** 便携版尚未签名。请核对来源和校验值，也可以查看[常见故障](docs/guide/troubleshooting.md)。

## 路线图

- **已发布** · v0.5.0 手绘、照片、整理和撤回。
- **进行中** · v0.8.0 大头萌宠、照片草稿和画板填充的发布前验证。
- **计划中** · 隔离环境的 Explorer 实测和混合缩放验证。
- **探索中** · 多只宠物同框时的主体选择。

[详细计划](ROADMAP.md) · [更新日志](CHANGELOG.md)

## 开发

在 Windows x64 安装 Node 24 和 Visual Studio C++ 生成工具，运行 `npm ci`，再运行 `npm start`。[构建与测试](docs/guide/development.md) · [重新录制](scripts/demo/README.md) · [v0.7 性能基线](docs/v0.7.0/performance-report.md) · [v0.8 实测](docs/v0.8.0/final-report.md)

## 参与贡献

[提交修复或测试](CONTRIBUTING.md) · [私下报告安全问题](SECURITY.md)

## 许可

应用代码采用 [MIT](LICENSE)。依赖和照片署名见[第三方声明](THIRD_PARTY_NOTICES.md)。[头部检测权重](models/pet-head/NOTICE.txt) 采用 CC BY-SA 4.0。
