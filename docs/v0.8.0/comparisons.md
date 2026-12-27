# From a photo to tiny paws · 四只宠物的上桌效果

[20 秒同屏视频 · MP4](motion.mp4) · [三种头身比 · PNG](ratios.png) · [12 个姿势](actions.png) · [独立表情层](expressions.png) · [取景与修正](automatic.png) · [完整演示](../media/demo.mp4)

每条短片从左到右展示实拍、全身贴纸和大头萌宠。留意挥爪、捡文件、抱文件跑、推车和投递。视频使用同一套桌宠绘制代码，放大动作以便比较。四只宠物都使用本地抠图、模型建议的选框和采样毛色。配饰和眼位由人选择，眨眼、挥爪和趴睡会使用独立表情层。在应用里，表情默认关闭。

The four loops compare the source, full-body sticker and photo buddy. Each uses the app's automatic mask, head box, coat sample and character renderer. Accessories and optional eye markers were selected by hand. Eye effects are off by default. The [full comparison](motion.mp4) also shows walking, running, wiping sweat, jumping, being picked up and sleeping.

## 橘猫 · New Kitten

[三种比例](kitten.png) · [动图](kitten.gif) · Austin Kirk

![橘猫挥爪、捡起和运送文件](kitten.gif)

两只耳朵都接近画面上沿。自动选框延伸到照片顶边，围巾盖住下巴和身体的连接处。你可以直接在应用中点「先用小橘猫试试」。

## 边牧 · Jill

[三种比例](collie.png) · [动图](collie.gif) · Lori Hurley

![歪头边牧戴着项圈搬运文件](collie.gif)

脸部有明显倾斜。手动标出两眼后，眨眼线沿两眼的连线倾斜。脸上的黑白花纹在走动和转向时保持原来方向。

## 黑猫 · Schwarze Katze

[三种比例](black-cat.png) · [动图](black-cat.gif) · Josef Wenzel

![黑猫戴着蝴蝶结推小车](black-cat.gif)

深色毛发配亮色蝴蝶结，能看清下巴和爪子的分界。自动抠图在前爪附近仍有少量草梗，切换到全身贴纸可手动擦掉。

## 长耳狗 · Dog Running toward Camera

[三种比例](running.png) · [动图](running.gif) · blogdnd

![下垂长耳的狗狗捡文件和推车](running.gif)

头部接近横椭圆。75∶25 时两侧耳朵容易遮住动作，65∶35 时四肢更醒目。四组对照后默认采用 70∶30，同时保留三档。

## 三种形象，同一个任务 · One task, three modes

![大头萌宠、全身贴纸和填色手绘角色一起捡起和送达文件](three-modes.gif)

上面三个形象都来自同一次应用录制。前两只来自同一张橘猫照片，第三只在画板上勾线、用填充工具上色。这里保留实拍眼睛原貌。大头萌宠有独立的关节和握爪动作。贴纸和单张绘画保留原本的轮廓，以身体倾斜、移动和道具跟随来表现动作。

These are three saved characters from one recorded editor session. The same kitten appears in both photo modes. The drawing was filled in the app. The photo buddy moves its paws and legs independently. The other two modes keep each silhouette intact.

## 哪些照片需要自己调整

[六张照片的自动结果和手动调整](automatic.png)保留了两个较难的例子。侧身的浅色狗手动调整了框，趴着的黑猫还调整了体型，背后的书本仍然可见。最好从耳朵到下巴重框，再放大查看，在「擦除」和「补回」间切换。调整时可撤销，原片和初次抠图分开保留。

The [six-photo sheet](automatic.png) includes two manually reframed examples. Books behind the resting cat and stray foreground details illustrate remaining limitations. The [model evaluation](model.md) measures detection separately from visual quality.

[摄影师、原始链接和许可 · Photo credits](../v0.7.0/photo-credits.md) · [各照片的实际参数 · Render settings](visual-inputs.json) · [编辑教程 · Editor guide](../guide/custom-pets.md)

The six photographs are used under [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Changes include resizing, cropping, background removal, optional overlays, compositing and animation. Rebuild the comparison assets locally with `npm run demo:buddy` on Windows x64.
