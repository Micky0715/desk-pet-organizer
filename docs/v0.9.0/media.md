# 从桌面到成片 · Draw to Life

[40 秒演示 · Watch the demo](https://github.com/Micky0715/desk-pet-organizer/raw/refs/heads/main/docs/v0.9.0/media/demo.mp4) · [实际测试](windows-live-validation.md) · [录制与复现](../../scripts/draw/README.md) · [镜头与音效时间表](../../scripts/draw/edits)

All drawings, window crossings, photo adjustments, previews, deliveries and restores in these edits come from real Windows sessions. A mouse driver used the app's brush, fill and save tools. Each jump crosses the window in a single recording. Only one pet is active at a time. The short edits cut waiting and confirmation steps for time. The full demo shows the user's decisions. The file icons and carts replay successful actions from approved test batches.

## 先看前六秒

| 作品 | 开头 | 鼠标点击 | 起跳 | 跨越窗口附近 | 首次接地 | 音效事件 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 主片 | 给猫补两条短腿 | 2.63 s | 4.03 s | 4.43 s | 4.67 s | 61 |
| 超短 | 给猫补两条短腿 | 1.90 s | 3.27 s | 3.67 s | 3.90 s | 34 |
| 横屏 | 从空白画板画猫 | 3.77 s | 5.13 s | 5.50 s | 5.77 s | 88 |

时间按 30 fps 成片取近似值。鼠标按下、姿态开始离开原位、部分笔迹跨过窗口和脚底着地是四个不同的时刻。锚点由实录、操作日志和轮廓确定。采集时间不均匀，音效瞬态与实测值会有约一帧的差别。

* **20 秒主片**从最后两笔开始。镜头在点击前后拉开，腾空时跟向左边，让落点和窗口一起入镜。问号和爱心出现后推近，鼠标轻碰并拖动。8.5 秒处开始搬大 PDF，再推小车。14.1 秒后依次切换到饭团、三眼怪和土豆。最后从火柴人切回小猫。
* **10 秒短片**保留笔迹、蓄力、起跳和首次回弹。4.23 秒切入搬运，7.1 秒后切换到三眼怪和饭团。
* **40 秒横屏**带中英双语字幕。前 8 秒画猫并让它跳出来，8–16 秒展示橘猫照片、全身抠图、头部选区、配饰和上桌。16–25 秒展示预览、确认、搬运。25–32 秒展示恢复操作，压缩等待时间。最后依次展示其他手绘和照片形象，再回到小猫。

## 可播放文件

本地交付页 `index.html` 可播放宣传片和五段实录。H.264、yuv420p，音效版为 48 kHz AAC 双声道。大小按十进制 MB。综合响度和真峰值是在 AAC 解码后复测的。两条竖屏的 `-sfx` 文件与默认音效版逐字节相同。

| 作品 | 画幅 | fps | 秒 | 帧 | 音效 / 静音 MB | LUFS / dBTP |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 20 秒竖屏 | 1080 × 1920 | 30 | 20.00 | 600 | 6.46 / 6.09 | -15.29 / -2.79 |
| 10 秒超短 | 1080 × 1920 | 30 | 10.00 | 300 | 3.52 / 3.31 | -15.24 / -2.85 |
| 40 秒横屏 | 1920 × 1080 | 30 | 40.00 | 1200 | 12.85 / 12.34 | -15.28 / -2.63 |
| 小猫 · 完整实录 | 1920 × 1080 | 30 | 70.90 | 2127 | — / 9.78 | — |
| 饭团 · 完整实录 | 1920 × 1080 | 30 | 64.73 | 1942 | — / 8.75 | — |
| 三眼怪 · 完整实录 | 1920 × 1080 | 30 | 73.30 | 2199 | — / 10.39 | — |
| 火柴人 · 完整实录 | 1920 × 1080 | 30 | 62.70 | 1881 | — / 8.55 | — |
| 土豆 · 完整实录 | 1920 × 1080 | 30 | 62.83 | 1885 | — / 8.55 | — |

The six animated previews, five transparent drawings and bilingual demo are versioned with the [media manifest](media/visual-files.json). The other edits, silent versions, original takes, editable drawings, audio stems and screen evidence live in the delivery folder. When sharing the preview, keep the [stable download](https://github.com/Micky0715/desk-pet-organizer/releases/latest) distinct from the new source preview.

## 剪辑和复看

拍摄环境为 Windows 10 x64 虚拟机，在 1920 × 1080 工作区操作打包后的程序。画板笔迹由[原始鼠标轨迹](../../scripts/draw/strokes.txt)生成，走真实编辑器、保存和上桌流程。原始全屏文件保存了采样时间和无损像素。按成片时间取最接近的实录样本，直接从源录屏构图。剪辑包括数字取景、手绘长过程加速、等待时间压缩、字幕和片尾。没有另贴角色、重建窗口、补绘遮罩或使用光流插帧。出生主镜头从点击前到落地保持原速。

五段完整 MP4 依次取自 `ccat`、`crice`、`dmonster`、`bstick`、`dpotato`。选择时比较了动作采样、首尾界面、鼠标轨迹、通知及连续性。未使用出现系统通知的那一条土豆素材。五段从采集启动后 36、36、39、41、0 毫秒处开始，略过前四条桌面采集初始化，全部在首次笔触之前。中间不剪切，帧率转换后长度按帧取整。原文件位于 `raw-recordings/takes`。另录三组橘猫操作，采用 `photoa`，使用同一张照片完成各阶段。

| 作品 | 主镜头帧号（含末帧） | 核对轮廓的帧数 | 最小边距（源像素） | 最窄笔迹宽度（输出像素） | 蓄力 / 离地 / 接地 / 回弹音效帧号 |
| --- | ---: | ---: | ---: | ---: | --- |
| 主片 | 60–192 | 81 | 70.12 | 158 | 114 / 121 / 140 / 144 |
| 超短 | 45–126 | 51 | 60.72 | 158 | 90 / 98 / 117 / 120 |
| 横屏 | 102–239 | 80 | 60.91 | 175 | 146 / 154 / 173 / 176 |

帧号从零开始。边距取真实笔迹到裁剪边框的最小距离，核对时段不计按钮响应和普通待机。按轮廓核对了跨窗主角和字幕的位置，再看光标、问号、脚底、推车和文件夹。三条宣传片分别试听成片、查看连续跳跃和窄屏画面，复看静音版。横屏第 817–842 帧变化很小，复查可见用户勾选「移动时最小化面板」后短暂停留，随后光标移到「确认恢复」。实录保留操作间歇和等待。逐帧解码记录、镜头取样表和复看图分别在 `test-evidence/exports` 和 `projects/timing`。

## README 循环

| 预览 | 画幅 | 帧 | 秒 | MB | 调色平均差 | 首尾平均差 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [hero-draw.gif](media/hero-draw.gif) | 960 × 620 | 192 | 9.60 | 2.71 | 1.011 | 0 |
| [draw-cat.gif](media/draw-cat.gif) | 452 × 396 | 112 | 5.60 | 1.74 | 0.955 | 0 |
| [draw-riceball.gif](media/draw-riceball.gif) | 452 × 396 | 112 | 5.60 | 1.68 | 0.988 | 0 |
| [draw-monster.gif](media/draw-monster.gif) | 452 × 396 | 112 | 5.60 | 1.81 | 0.927 | 0 |
| [file-carry.gif](media/file-carry.gif) | 840 × 528 | 269 | 13.45 | 1.64 | 0.989 | 0.177 |
| [photo-pet.gif](media/photo-pet.gif) | 770 × 496 | 174 | 8.70 | 3.21 | 1.656 | 0 |

所有动图按 20 fps 取样，单帧 50 ms，无限循环。差值是逐像素、逐通道绝对差的均值，通道范围 0–255。调色比较 GIF 与无损 RGB 母版。首尾比较最后一帧与第一帧。逐张看了循环衔接、角色边缘以及调色误差最高的帧。照片动图的开头把原图和抠图并排，三张手绘图为脚底和接触阴影留出空间。

## 音效和署名 · Audio and credits

[foley.py](../../scripts/draw/foley.py) generates the 16 original sound effects under the repository’s [MIT license](../../LICENSE). It combines seeded noise, filtered friction, short impulses and pitch changes. The four stems and stereo mix are retained as 48 kHz WAV files. No background music, game samples or character voices are included.

* **画笔和纸张** · pencil, click, paper
* **运动** · wake, spring, jump, air, land, rebound, step
* **表情** · curious, glint, brand
* **搬运** · effort, file, wheel

全部音效为原创合成，按 MIT 许可提供。四组独立音轨、混音、单项 WAV 和各自的时间表在本地 `audio` 目录。没有配乐或人声。保留[第三方组件](../../THIRD_PARTY_NOTICES.md)和[其他示例照片](../v0.7.0/photo-credits.md)各自的许可。

横屏和照片动图使用 Austin Kirk 拍摄的 [New Kitten](https://www.flickr.com/photos/aukirk/8235891647)，采用 [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)。演示中对原图做了裁切、抠图、缩放，配上卡通身体和围巾。转载包含照片的画面时请保留作者、作品链接、许可链接和改动说明。

The kitten in the demo and photo loop is [New Kitten](https://www.flickr.com/photos/aukirk/8235891647) by Austin Kirk, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Cropped, segmented, resized and paired with an original cartoon body and accessories in TidyPet. Retain this credit when sharing those edits. The Windows shell, wallpaper, fonts and icons appear in context during use. No Windows media or font files are redistributed with the project.
