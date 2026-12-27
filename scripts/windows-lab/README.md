# Isolated Shell validation

Use a fresh, disposable Windows VM with no personal files. The scripts are excluded from the release. They do not create host accounts, take over the host shell or modify any host settings.

1. In the build checkout, run `node scripts/windows-lab/fixtures.js <absolute-staging-path>` with a **new** leaf named `TidyPet-fixtures`. The staging parent must exist. The 35 files include selectable PDFs, zipped Office XML, images, unresolved text, an empty item and a genuine archive over 8 MiB. Two old documents inside the three existing directories intentionally share a name with a loose file.
2. Copy the stage to `C:\Lab\TidyPet-fixtures` on the disposable guest. Copy the candidate's own `resources/desktop-icons.exe` to `C:\Lab\desktop-icons.exe`. Keep the staging area outside Desktop. There must be no network shares or personal accounts.
3. The guest guard expects a local standard test account named `TidyPetLab` or `小橘测试` on `TIDYPET-W10` or `TIDYPET-W11`. On that guest only, run `seed.ps1 -Disposable` once. It refuses to reuse a populated workspace and creates real shortcuts to Notepad, File Explorer and Edge.
4. Save the layout with `manifest.ps1 -Label baseline`. Labels must be unique. Launch the shipping app and complete preview, one manual correction and organization. Inspect the destination, exit, start it again and restore. Capture a second manifest. Preserve the originals privately in the VM's local application-data evidence directory.
5. Run `node scripts/windows-lab/compare.js baseline-manifest.json restored-manifest.json` on the transferred reports. It exits nonzero for *any* difference, including expected additions. Audit expected conflict cases individually. Paths and Shell names in raw evidence must stay private.

Folder creation, captures and downloads belong to the disposable VM. The UI and file proofs remain independent. An unresolved or unstable observation is never an icon pass. The desktop layout test does not establish that mouse input works.
