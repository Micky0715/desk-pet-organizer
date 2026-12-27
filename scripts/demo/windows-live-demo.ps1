# Run ONLY in a disposable Windows 10/11 VM or a dedicated empty lab account.
# No recording or desk access by default. This script never creates accounts.
[CmdletBinding()]
param([switch]$Record, [switch]$Disposable, [switch]$Check, [switch]$Rehearse)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
Push-Location -LiteralPath $project
try {
  if ($Rehearse) {
    if ($Record -or $Check -or $Disposable) { throw 'Use -Rehearse by itself. It never records.' }
    & node node_modules/electron/cli.js scripts/demo/windows-rehearsal.js
    if ($LASTEXITCODE -ne 0) { throw 'Rehearsal failed.' }
    return
  }
  if ($Record -and $Check) { throw 'Choose either -Check or -Record.' }
  if ($Record -and (-not $Disposable -or [Environment]::UserName -cne 'TidyPetLab')) {
    throw 'Recording requires -Record -Disposable inside the isolated TidyPetLab account.'
  }
  if (-not [Environment]::Is64BitOperatingSystem) { throw 'Windows x64 required.' }
  & node scripts/demo/windows-stage.js --check
  if ($LASTEXITCODE -ne 0) { throw 'Capture dependencies unavailable.' }
  if (-not $Record) {
    Write-Output 'Preflight only. No screen or desktop was read. See scripts/demo/README.md.'
    return
  }
  if ([Environment]::UserDomainName -ine [Environment]::MachineName) { throw 'Use a disposable local user.' }
  $desktop = [Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)
  $expected = Join-Path $env:USERPROFILE 'Desktop'
  if ($desktop -ine $expected -or $env:USERPROFILE -notmatch '^[A-Za-z]:\\Users\\TidyPetLab$') { throw 'Profile or Desktop redirection detected.' }
  foreach ($dir in @($env:USERPROFILE,$desktop)) {
    $item = Get-Item -Force -LiteralPath $dir
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Refusing reparse points.' }
  }
  if ($project.StartsWith($desktop + '\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Put the project outside Desktop.' }
  $common = [Environment]::GetFolderPath([Environment+SpecialFolder]::CommonDesktopDirectory)
  foreach ($dir in @($desktop,$common)) {
    $left = @(Get-ChildItem -LiteralPath $dir -Force | Where-Object { $_.Name -ine 'desktop.ini' })
    if ($left.Count) { throw 'Use an empty user and public Desktop in an isolated image. No cleanup performed.' }
  }
  Add-Type -AssemblyName System.Windows.Forms
  $screens = [Windows.Forms.Screen]::AllScreens
  if ($screens.Length -ne 1) { throw 'Use one 1920x1080 monitor for this capture.' }
  if (-not (Get-Process -Name explorer -ErrorAction SilentlyContinue)) { throw 'Explorer required.' }
  Write-Output 'Recording only this disposable Windows session. No microphone, no uploads.'
  $env:TIDYPET_LAB_DESKTOP = $desktop
  $env:TIDYPET_DISPOSABLE_SESSION = 'confirmed'
  try {
    (New-Object -ComObject Shell.Application).MinimizeAll()
    & node scripts/demo/windows-stage.js --record
    if ($LASTEXITCODE -ne 0) { throw 'Recording did not pass verification. Check the retained test session.' }
  } finally {
    Remove-Item Env:TIDYPET_LAB_DESKTOP -ErrorAction SilentlyContinue
    Remove-Item Env:TIDYPET_DISPOSABLE_SESSION -ErrorAction SilentlyContinue
  }
} finally {
  Pop-Location
}
