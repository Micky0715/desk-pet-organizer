# 本地前景分割选型

|候选|依据与决策|
|---|---|
|原颜色法|冻结清单 82 张，无权重，成本低。独立测试 IoU 0.516。保留为显式备用与异常回退。|
|U²-NetP|实测同一清单 82 张，测试 IoU 0.790。4,574,861 字节，CPU 中位约 700 ms。默认随包离线提供。无宠物分类、部位识别或身份辨认。|
|完整 U²-Net|与轻量版同系列，[上游](https://github.com/xuebinqin/U-2-Net)列出两档权重。体积超出本版本 10 MiB 目标。未运行，不推断效果。|
|IS-Net / DIS|[仓库](https://github.com/xuebinqin/DIS)对代码、评测与数据分别声明许可，[权重许可讨论](https://github.com/xuebinqin/DIS/issues/150)不足以确认拟分发权重的完整授权。未运行或打包。|
|BiRefNet lite|[候选 ONNX 文件](https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/tree/de15b22ba131738a16dff04aab8bdf8dc32e3ac1/onnx)标 MIT。检查文件元数据，FP16 114,538,221 字节，FP32 224,005,088 字节，输入 1024 × 1024。均超出权重预算，未推理，不给实测结论。|

## 部署与许可

[原作者对模型许可的说明](https://github.com/xuebinqin/U-2-Net/issues/208)与[Apache 2.0 文本](../../models/u2netp/LICENSE.txt)支持在履行其条件时商业使用和再分发已发布权重。训练数据另有权利边界，未分发训练集。采用 [rembg 的 ONNX 转换](https://github.com/danielgatis/rembg/releases/tag/v0.0.0)，保留[转换项目 MIT 声明](../../models/u2netp/LICENSE-rembg.txt)和来源。未改变权重。照片另按[独立许可](photo-credits.md)使用，作者不为产品背书。

[ONNX Runtime Node](https://onnxruntime.ai/docs/get-started/with-javascript/node.html) 1.31.1 运行 Windows x64 CPU 路径。输入 RGB NCHW 1 × 3 × 320 × 320，等比缩放并延伸边缘，以最大通道值和 ImageNet 均值、标准差归一化。只读取首个融合输出 1 × 1 × 320 × 320。反映射后用颜色引导处理连续 Alpha，不按单个主体截断。启动时不加载模型。独立进程校验模型、解码与推理，最后一次请求获胜，30 秒超时，空闲 40 秒或编辑器释放时结束进程。异常结果有提示。没有 Python、CUDA 或在线下载依赖。

打包只保留 x64 CPU 的 onnxruntime.dll 与 Node 绑定。DUMPBIN 确认 DirectML 为延迟加载项。隔离副本省去 DirectML.dll 和 dxcompiler.dll 后重新执行实拍猫图，786,432 个 Alpha 字节的 SHA-256 与原组合完全一致，为 `705af423f5f225101c4dcaffc4c01af2b4872e78e876442855c76566bcf6d9ee`。本机此次 CPU 推理的模块列表也没有载入两项图形库。

Windows CPU 绑定仍依赖系统的 [Visual C++ x64 运行库](https://onnxruntime.ai/docs/install/)，见[排查步骤](../guide/troubleshooting.md)。缺失或损坏时显示提示，并保留基础抠图与原图操作。未在没有运行库的全新 Windows 镜像验证。

镜像体积应计入运行时 DLL 和绑定。使用统一离线版可以缩短首次打开到导入照片之间的步骤，避免下载失败或缓存错配。完整体积与实机条目见最终报告。
