# v0.8.0 公开发布检查表

- [x] 应用能够独立运行
- [x] 普通用户无需配置开发环境
- [x] 正式包通过干净 Windows 启动测试
- [x] 图片模型可以离线加载
- [x] 真实宠物照片创建成功
- [x] 画板与颜色填充正常
- [x] 桌宠拖动正常
- [x] 文件整理和撤回正常
- [x] 真实 Windows 桌面基本流程通过
- [x] 不存在已知文件丢失问题
- [x] 不存在错误覆盖问题
- [x] Overlay 不阻塞正常用户操作
- [x] 不存在已知严重崩溃
- [x] 已完成相关自动化测试
- [x] 第三方许可信息完整
- [x] 安装包哈希已生成
- [x] Release Notes 已准备
- [x] README 下载链接更新方案正确

## 本轮的判断依据

以上项目针对 [e5a52c3](https://github.com/Micky0715/desk-pet-organizer/commit/e5a52c30d86108c4cae2918ed9e4a39ee0da05bf) 构建的便携版和解压版。结论以实际覆盖的样本和系统为限。

- [干净 Windows 启动、离线照片、手绘和输入检查](windows-validation.md)。首份候选因 Windows 11 的透明点击问题停止发布，修正后换用同一提交的全新构建。
- [自动化检查、升级与打包](automated.md)。[Windows CI](https://github.com/Micky0715/desk-pet-organizer/actions/runs/52168800104) 全部 21 个步骤通过。
- [文件和位置的独立复核](windows10-recordings.json)与 [Windows 11 的四种布局](windows11.json)。在所测样本中未观察到文件丢失、错误覆盖或持续拦截输入。一次 Explorer 布局等待超时已记录，重试及撤回均通过。新文件占位和自动排列等限制见[恢复说明](../../guide/recovery.md)。
- [包体与依赖](performance-review.md)、[第三方声明](../../../THIRD_PARTY_NOTICES.md)、[照片授权](../../v0.7.0/photo-credits.md)、[已审查媒体](media.md)。
- [正式版文件清单](assets.json)与[图片清单](visual-files.json)。检查项包括两份程序交付件、两份独立校验文件、汇总校验以及两个真实录屏剪辑。短视频和社交文案另外本地交付。

发布后按[交付报告](final-report.md)核对真实下载和用户路径。
