# Security and file safety

The [current public release](https://github.com/Micky0715/desk-pet-organizer/releases/latest) and the current development branch are the first places to reproduce a report. Older releases may lack newer recovery checks. This project makes no guaranteed response-time or backport commitment.

## Report privately

Open the repository's **Security** tab. Use **Report a vulnerability** if offered. Availability depends on the repository settings. [GitHub's private reporting instructions](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability) explain that workflow. If the button is absent, open a minimal issue asking the maintainer for a private contact channel. Do not include any vulnerability details in that request.

Provide the version, Windows edition, affected workflow, impact and minimal synthetic reproduction privately. Omit personal paths, document content, photos, full logs and credentials. Keep private discussions private until the maintainer has had a chance to investigate.

## Interrupted file operations

Stop repeating a failing action. Preserve both files, the two directories and the profile. Back up copies before attempting manual changes. [Recovery guide](docs/guide/recovery.md)

## Trust boundaries

The portable build is unsigned. Compare the published SHA-256 before launching. Content extraction runs locally on the user's files. A local parser still processes untrusted input. Avoid intentionally opening suspicious files. Never run the app as administrator just to bypass an access error. Routine automated tests must use isolated data and simulated Shell writes.

## 中文

优先说明当前公开版本或开发分支的情况。通过仓库 Security 页里的「Report a vulnerability」私下报告。若未启用该功能，请只公开询问维护者如何私下联系，切勿在公开问题中写漏洞细节。私下提供最小的合成复现、版本、环境和影响，移除私人路径、文档、照片、完整日志和凭据。文件操作中断时先保存两处文件和配置，再参照[恢复指南](docs/guide/recovery.md)核对。
