# 依赖与分发检查

在 Windows x64、Node 24.16.0、npm 11.13 系列上检查锁文件和实际安装。对照对象为公开 v0.5.0 的依赖树与当前 v0.6.0 工作树。

|范围|实测结果|
|---|---|
|原始 `npm audit`|涉及 11 个包，7 中等、2 高、2 严重。含上层传递影响和开发工具。|
|新版 `npm audit`|0 个已知漏洞。|
|新版 `npm audit --omit=dev`|0 个已知漏洞。|
|独立 `npm ci`|新增 304 个本机适用包，审计 305 个包，0 个已知漏洞。Electron 首次通过 Node 引入时获取锁定二进制，已验证版本。|
|包清单|锁文件条目均有许可元数据。当前 Windows x64 安装的 33 个生产依赖及适用许可见[清单](../../THIRD_PARTY_NOTICES.md)。|

## 风险处理

- PDF.js 从 3.11.174 升到 6.5.438。参见 [PDF.js 安全公告](https://github.com/advisories/GHSA-wgrm-67xf-hhpq)。旧版已经关闭求值选项，审计命中不能单独证明本应用实际可被利用。更新后主进程和隐藏 PDF 页面均走模块入口。保留 `isEvalSupported: false`，使用带版本的本地渲染依赖。对文本 PDF、清晰纯图 PDF 和读取失败路径分别检查。
- 构建链固定 cross-spawn 7.1.1、tar 8.2.0、受影响分支的 minimatch 11.0.22 与 semver 7.8.6。可对照 [cross-spawn 公告](https://github.com/advisories/GHSA-w3gc-668g-rf8f)和 [tar 公告](https://github.com/advisories/GHSA-7c32-79xj-j3jp)。涉及主版本差异的覆盖项应在升级 electron-builder 时再评估，构建流程已单独测试。
- 依赖安装仍提示开发链内的 inflight 1.0.6、glob 7.2.3、rimraf 2.6.3、boolean 3.2.0 已弃用。它们未作为生产包收集。继续跟踪上游替换。审计只涵盖查询时 npm 数据库报告的事项，无法覆盖所有原生代码、外部二进制或后续漏洞。
- `scripts/notices.js` 收集包内许可证和字体、图像解码器等附加声明。JSZip 选用 MIT 许可。项目生成脚本、原创建模图形和合成测试文件随项目发布。系统字体仅在本机参与渲染。开发用的 FFmpeg 与 FFprobe 包标注 GPL，程序文件不随应用分发。应用内 Electron 自带的多媒体组件与外部编码程序分开核对。
- 发布前应复核许可清单和未签名状态。这里记录工程检查与声明来源，不能替代完整的许可合规审核。

## 复测

```powershell
npm.cmd ci
npm.cmd audit
npm.cmd audit --omit=dev
npm.cmd ls --omit=dev
npm.cmd run docs:check
npm.cmd run dist
npm.cmd run test:portable -- --both
npm.cmd run test:all -- --packed
```

实际检查包括独立的 MSVC 编译、ASAR 文件表与解包目录、许可正文、Electron 版本、EXE 校验和以及隔离的样例记录。CI 只配置读取仓库和本机构建，没有发布和上传步骤。
