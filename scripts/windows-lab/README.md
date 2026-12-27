# Isolated Shell validation

Use a fresh, disposable Windows VM with no personal files. The scripts are excluded from the release. They do not create host accounts, take over the host shell or modify any host settings.

1. In the build checkout, run `node scripts/windows-lab/fixtures.js <absolute-staging-path>` with a **new** leaf named `TidyPet-fixtures`. The staging parent must exist. The 35 files include selectable PDFs, zipped Office XML, images, unresolved text, an empty item and a genuine archive over 8 MiB. Two old documents inside the three existing directories intentionally share a name with a loose file.
2. Copy the stage to `C:\Lab\TidyPet-fixtures` on the disposable guest. Copy the candidate's own `resources/desktop-icons.exe` to `C:\Lab\desktop-icons.exe`. Keep the staging area outside Desktop. There must be no network shares or personal accounts.
3. The guest guard expects a local standard test account named `TidyPetLab` or `小橘测试` on `TIDYPET-W10` or `TIDYPET-W11`. On that guest only, run `seed.ps1 -Disposable` once. It refuses to reuse a populated workspace and creates real shortcuts to Notepad, File Explorer and Edge.
4. Save the layout with `manifest.ps1 -Label baseline`. Labels must be unique. Launch the shipping app and complete preview, one manual correction and organization. Inspect the destination, exit, start it again and restore. Capture a second manifest. Preserve the originals privately in the VM's local application-data evidence directory.
5. Run `node scripts/windows-lab/compare.js baseline-manifest.json restored-manifest.json` on the transferred reports. It exits nonzero for *any* difference, including expected additions. Audit expected conflict cases individually. Paths and Shell names in raw evidence must stay private.

Folder creation, captures and downloads belong to the disposable VM. The UI and file proofs remain independent. An unresolved or unstable observation is never an icon pass. The desktop layout test does not establish that mouse input works.

## Comparing the four layouts

For the irregular 42-icon test, run `scatter.ps1 -Disposable` **before** saving the baseline, only in the seeded guest. It requires one 1920×1080 display, a specific work area and a verified grid anchor. The Windows 10 and 11 test images use different row heights. The fixture reads the live pitch, checks protected cells and places the 35 test items. The real app has no dependency on this setup.

Use a common prefix such as `run`. For each of `hold`, `pack`, `type` and `keep`, capture four runs. Each run starts at the same verified baseline. For example, the regular compact run uses `run-pack-normal-moved` and `run-pack-normal-back` as manifest labels.

|Suffix|Action|
|---|---|
|`normal`|Manually send 笔记 02.txt to 阅读清单, keep 03-17.md in place and move the remaining selection. Then restore the batch.|
|`restart`|Repeat the same selection, exit completely and reopen. Restore from history. Use the ending `-new-back` for the last manifest.|
|`partial`|Redirect Resume.pdf and Invoice.pdf to the seeded folders with same-name files. Hold 正在使用.txt open without sharing until the commit ends. Release the handle before the manifest. Verify the failure in the UI, check the old and new documents and undo.|
|`icons`|Use only the layout command and undo. In Keep mode verify that the command is disabled and capture only the unchanged `-back` manifest.|

On the machine holding the private evidence, run `node scripts/windows-lab/matrix.js baseline-manifest.json <evidence-directory> run`. The check compares physical operations, preserved files and Shell positions. Keep the raw output out of public reports. Independently confirm the visible warnings, file count, disabled controls and process exit.
