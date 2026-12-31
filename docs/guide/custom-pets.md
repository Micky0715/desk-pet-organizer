# Make it yours · 创建和切换桌宠

Click **更换形象** on the panel. Choose **大头萌宠** for an articulated companion, **全身贴纸** for the full silhouette or **画一只** for a sketch. **形象库** holds saved characters and the built-in tabby. All editing runs on your PC.

在面板点「更换形象」。前三个标签分别创建大头萌宠、全身贴纸和手绘桌宠。第四个「形象库」收纳用过的形象和内置团子猫。从 v0.5.0 升级的旧形象可以继续使用。旧版只保存最终图片，重新裁头或切换模式需要导入原片。

[Compare the three modes · 三种模式同屏对比](../v0.8.0/three-modes.gif) · [标记眼睛](../v0.8.0/eye-editor.png) · [小窗口布局](../v0.8.0/compact-editor.png)

![A real photo in the portrait editor](../media/buddy-editor.png)

## Photo buddy · 大头萌宠

1. Click **先用小橘猫试试**, pick a JPG or PNG up to 24 MB, drop one onto the editor or paste from the clipboard. Start with a single pet whose ears and chin are visible. A transparent PNG keeps its alpha.
2. Drag the selection, resize it at a corner or hold **Shift** and draw a replacement. Use zoom and rotation for fine adjustments. **擦除** removes background. **补回** paints from the original. **还原** resets the crop, head mask and eye markers. Undo and redo work in the editor.
   If the centre looks empty, check the selection, then choose **补回脸部** to restore alpha from the original, or **仍看预览** to inspect the current mask. For a small missing patch use **补回 → 补回脸部**, followed by the brush if necessary. The sticker has a separate mask.
3. Choose a cat, dog or plush body. Use the sampled coat color or choose one. Try the [three proportions](../v0.8.0/ratios.png), with 70∶30 selected initially. A scarf, bow or collar sits over the joint. The backpack is independent.
4. Optional expressions start off. Open **标眼睛**, click the centers of both eyes, then check **表情叠层**. The marks live above the photo. Try a wave or nap, disable the layer to see the original or click **重标** to start again. Angled faces or covered eyes can look better with the layer off.
5. Pick a motion, name, size and starting position. Use **让它上桌** on first launch or **应用形象** in the panel. **取消** discards unsaved edits.

先试小橘猫，也可以选择、拖入或粘贴 24 MB 以内的 JPG、PNG。尽量选脸部清晰、耳朵和下巴都入镜的单只猫狗。透明 PNG 会保留原透明通道。

拖选框移动，拉四角改变大小。按住 **Shift** 拖动或点「重新框选」重画范围。「缩放」改变取景大小，「旋转」调整预览方向。「擦除」可以去掉肩膀与杂物，「补回」会从原图找回毛发。手动补回的区域仍受选框边界约束。耳尖缺失时，先扩大选框，再补回。

如果抠掉了大半张脸，预览会提醒你。先检查框里确实是宠物，再点「补回脸部」，也可点「仍看预览」查看当前蒙版。小缺口可在「补回」下点「补回脸部」或用笔修补。操作能撤销，不会改动全身贴纸。[看三张实际修正案例](../v0.8.0/field-check.md)。

猫咪、狗狗、通用萌宠共用一套骨骼。毛色可以自动匹配，也能手选。三档头身比默认为 70∶30。围巾、蝴蝶结和项圈三选一，也可以不戴。小背包单独开关。右侧可预览[各个动作](../v0.8.0/actions.png)。

[表情叠层](../v0.8.0/expressions.png)默认关闭。想试试就点「标眼睛」，分别点击两只眼睛的中心，再打开「表情叠层」。试试挥爪或睡觉。点「重标」可以改位置，取消勾选立即恢复原貌。侧脸或遮挡明显时建议关闭。点「还原」会重置取景、头像蒙版、角度和眼位，可撤销。

## Full-body sticker · 全身贴纸

Switch tabs on the same photo. **并排** and **滑动** show the original beside the result. Drag a crop on the right to retry just that area. Use **细修** to adjust the silhouette and **位置与道具** to move the file grip. **初次抠图** returns to the first segmentation. **原图** restores the original background.

切换到「全身贴纸」可沿用同一张照片。用并排或滑动核对边缘，在右图拖动裁剪框后点「框内重试」。放大后可平移、擦除、补回或用魔棒去掉近似色。展开「位置与道具」调整拿文件的位置。「初次抠图」恢复第一次分离的透明度，「原图」恢复原片背景。头像和全身修正互不覆盖。

## Draw · 画一只

![画笔勾线、点击填充、补上细节](../media/paint-bucket.png)

Use **B** for brush, **G** for a contiguous fill and **E** for eraser. Close any gaps before filling. Paint and lines are separate layers. A click on an ink line recolors its connected stroke. The eraser clears both layers. Use **Ctrl+Z** to undo and **Ctrl+Y** or **Ctrl+Shift+Z** to redo. Applying a drawing saves a transparent PNG.

按 **B** 画封闭轮廓，选颜色后按 **G**，点击要上色的区域。填色只沿相邻的同色像素扩展。点在线条上会替换相连的同色线条。漏色时先按 **Ctrl+Z**，补齐缺口后再填。**E** 同时擦除线条和底色。**Ctrl+Y** 或 **Ctrl+Shift+Z** 重做。手绘应用后保存为透明 PNG。

### Draw to Life · v0.9.0 源码预览

**保存画稿** saves both layers, including empty space around the picture. **让它活过来** saves first, then moves the drawing across the editor boundary. The panel may shift to leave room. To edit later, open **形象库**, select the drawing and choose **继续画**. A v0.8 drawing opens as a flat copy. The old file stays in the library.

「保存画稿」会连同原来的空白位置一起保存笔迹和填色。「让它活过来」会先保存，再起跳。窗口太大时会先给桌宠让出一块落脚的地方。回到「形象库」，选中画稿，点「继续画」就能修改。v0.8 的旧手绘会生成单层副本，原图仍在库中。

Press **Esc** while jumping to keep the old companion. Uncheck **起跳动画** to apply immediately. Quiet mode, reduced motion or system preferences can also skip the jump. [How the handoff works](../v0.9.0/draw-to-life-design.md)

起跳时按 **Esc** 会保留之前的桌宠，新画稿仍在形象库中。取消勾选「起跳动画」可直接上桌。安静模式、减少动态效果或系统设置也可能跳过起跳。

## Saved photos · 照片草稿

Open **形象库**, select the saved photo character and click **继续编辑照片**. When you first open the gallery, you can also click either photo tab to use the selected pet immediately. You can switch modes after a restart even when the source file is elsewhere. Applying a photo stores the original file bytes, including any EXIF metadata, the initial mask, both edited masks and settings under `%APPDATA%\TidyPet\photo-projects`. Mask resolution is limited to 1024 pixels along the longer side. Display PNGs use a 400-pixel square. The original path is unnecessary. A repeated identical export for the same photo and mode updates that entry’s settings. Earlier versions saved only the final PNG and require a new import to edit the original.

应用后可从「形象库」选中照片角色，点「继续编辑照片」，重启后仍能换模式。刚打开形象库时，也可以直接点上方任一照片标签，沿用选中形象的原片。原片副本含照片自带的元数据，和初次抠图、两份修正蒙版及设置一起留在本机。蒙版长边最多 1024 像素，展示图为 400 × 400。旧版本只保留了成品，想修原图需要重新导入。同一照片、同一模式再次保存相同 PNG 时会更新该形象设置。

To remove a character, switch to another one first. Select the inactive entry and confirm **删除这个形象**. The app removes its verified private draft only when no other entry needs it. Your source file stays untouched. Avoid sharing private drafts or logs.

删除前先切换到另一个形象，再选择要删除的旧形象并确认。仅在不再被其他形象使用且校验完整时，应用才会清理对应的本机草稿。源文件不受影响。请勿在公开问题中附上私人草稿或日志。

## Move, quiet or find the pet · 拖动与找回

Drag the center, even in a hollow drawing. Release to save. Use **找回桌宠** in the panel or tray if a display changes. Settings control walking, motion, bubbles, reminders and deliveries. Quiet mode depends on the status Windows reports.

按住角色中心拖动，空心线稿中部也可抓取，松开保存位置。若断开显示器后找不到桌宠，用面板或托盘「找回桌宠」。在设置里调整行走、动画、气泡、提醒和搬运表现。Windows 报告全屏或演示状态时会减少打扰。

## Backup · 备份

Quit from the tray, then back up the entire `%APPDATA%\TidyPet` folder, including `drawings`, photo projects and the undo journal. 完全退出后备份整个应用数据目录，以保留原始画稿、照片、形象和撤回记录。请自行保管原始照片。

[Photo credits · 样例授权](../v0.7.0/photo-credits.md) · [Known failures · 失败案例](../v0.7.0/cutout-bad-cases.md) · [English home](../../README.md) · [中文首页](../../README.zh-CN.md)
