# Contributing to TidyPet

Thanks for helping someone feel comfortable trusting a desktop pet with their files.

1. Try the [isolated sample](docs/guide/quick-start.md). Report problems with invented filenames and a small set of steps. Include Windows version, display scale, TidyPet version and whether the source was Desktop, Sample or a chosen folder.
2. Follow the [Windows build guide](docs/guide/development.md). Work on a focused branch and add a regression test that shows the behavior. Run `npm run test:all`, `npm run eval` and `npm run docs:check`. For packaging changes also build and smoke-test the executable.
3. Describe the effect on previews, user consent, undo and stored data. Explain how to reproduce your results. Identify any simulated components and skipped tests. Keep the two READMEs and guides aligned.
4. Use synthetic file fixtures. For segmentation use the [licensed evaluation protocol](docs/v0.7.0/vision-evaluation.md) and check attribution before including any image. Remove private paths, history, credentials and personal photos. Keep installers, raw sessions and native build output out of Git. Only include original or clearly licensed contributions.

## Review boundaries

- Classification providers return evidence and candidates. They do not receive a file-moving API. Main-process code must revalidate a preview, scope and approval before each batch.
- Keep explicit confirmation, no-overwrite behavior, recovery evidence and old test assertions. A suggestion or reminder cannot authorize a move.
- Change test expectations only to reflect a documented change. Keep evaluation labels independent from classifier tuning. Use a separate test account or VM for Shell writes.
- [Security reports](SECURITY.md) belong in a private channel.

## 中文

欢迎用合成样例提交问题与修复。写明系统、版本、缩放、来源和复现步骤。按[开发指南](docs/guide/development.md)运行完整测试、分类回归和文档检查。涉及移动时请覆盖取消、冲突、崩溃及撤回，标明哪些测试用了模拟桌面。不要提交真实路径、整理记录、私人照片、密钥、便携包或未经许可的素材。分类模块只提建议，写入必须经过授权和执行前核对。安全问题请按[安全说明](SECURITY.md)私下处理。
