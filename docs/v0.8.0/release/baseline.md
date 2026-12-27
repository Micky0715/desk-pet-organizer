# 开工基线 • 2026-12-27

- 远端 [Micky0715/desk-pet-organizer](https://github.com/Micky0715/desk-pet-organizer) 为公开仓库。开工时 `main` 与 `origin/main` 同指 [666d69c](https://github.com/Micky0715/desk-pet-organizer/commit/666d69cfc3eae4cdc43bed78aa96d8436aa62f34)，工作树干净。唯一标签和公开 Release 为 [v0.5.0](https://github.com/Micky0715/desk-pet-organizer/releases/tag/v0.5.0)。[Windows CI](https://github.com/Micky0715/desk-pet-organizer/actions/runs/52118533186) 通过。该结果只对应起点。
- package 与 lockfile v3 同为 0.8.0，运行依赖一致。Windows x64，Node 24.16.0，npm 11.13，Electron 45.4.1。打包使用 electron-builder，ASAR 外放原生模块、CPU 模型、样例、第三方许可与桌面助手。
- 基线目录包 499,034,544 字节。旧 EXE 142,871,637 字节，SHA-256 `a0300f246704f2956bc3c4a05d9b1328c5df28baff7e4ef5a8a6b2f46f3a63d1`。旧 ZIP 222,055,534 字节，SHA-256 `851caad8d10f89a1b1fdd1a39f7b79b8d334483e0de14ab487186a012ca32566`。它们早于保护目录别名修复。旧包与文档/媒体归档在实验目录 `baseline-666d69c`，媒体归档 SHA-256 `2f8d9fffc2a56e6c40285c8f3b85fd0e4c068711171a402f1877ae30d8568fac`。
- 对照[上一轮报告](../final-report.md)、[头框](../model.md)、[76 张回看](../field-check.md)、[分割评测](../../v0.7.0/cutout-benchmark.md)。历史 70 张测试 IoU 0.790。381 个头框中 344 个 IoU 达到 0.5。76 张中 59 个身体类别相符、15 个不符、2 个通用，12 只猫误判为狗。这些历史数字须与本轮重新测量分栏。
- 上次模拟桌面演示移动 33 个，留在原位 2 个。源文件哈希有核验，图标由模拟器提供。既有实机脚本要求开发目录、特定用户和空桌面，不能单独证明普通用户在干净系统双击便携版的完整体验。
- 静态审查发现常驻桌宠窗为透明矩形，当前只对全屏演出窗显式忽略鼠标。需通过真实底层命中验证。撤回已有独立图标重读与文件身份比较，需测高延迟、系统重排和新增项目。旧中英首页主入口指向实际存在的 v0.5.0，v0.8.0 尚未发布。
