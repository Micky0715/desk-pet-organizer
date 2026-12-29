# Run in an x64 Visual Studio Developer PowerShell on Windows.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Output)
$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath $Output) {throw 'Choose a fresh output directory'}
$dest = (New-Item -ItemType Directory -Path $Output).FullName
$fx = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319'
Push-Location -LiteralPath $dest
try {
  & cl.exe /nologo /std:c++17 /MT /W3 /LD /O2 /EHsc "$PSScriptRoot\Screen.cpp" /link /OUT:TidyCapture.dll d3d11.lib dxgi.lib advapi32.lib user32.lib gdi32.lib
  if ($LASTEXITCODE) {throw 'Desktop Duplication helper build failed'}
  & "$fx\csc.exe" /nologo /platform:x64 /target:winexe /optimize /codepage:65001 /r:System.dll /r:System.Management.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll "/r:$fx\WPF\WindowsBase.dll" "/r:$fx\WPF\UIAutomationClient.dll" "/r:$fx\WPF\UIAutomationTypes.dll" /out:DrawLab.exe "$PSScriptRoot\DrawLab.cs" "$PSScriptRoot\Recorder.cs"
  if ($LASTEXITCODE) {throw 'Input and test driver build failed'}
  Copy-Item -LiteralPath "$PSScriptRoot\strokes.txt" -Destination $dest
  foreach ($file in 'DrawLab.exe','TidyCapture.dll','strokes.txt') {
    $hash = [Security.Cryptography.SHA256]::Create()
    $data = [IO.File]::OpenRead((Join-Path $dest $file))
    try { [BitConverter]::ToString($hash.ComputeHash($data)).Replace('-','') + '  ' + $file }
    finally { $data.Dispose(); $hash.Dispose() }
  }
} finally {Pop-Location}
