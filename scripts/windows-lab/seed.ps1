# Deliberately restricted to a fresh, local, synthetic guest.
[CmdletBinding()]
param([switch]$Disposable)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if (!$Disposable -or $env:COMPUTERNAME -notin 'TIDYPET-W10','TIDYPET-W11' -or
    $env:USERNAME -notin 'TidyPetLab','小橘测试' -or
    $env:USERDOMAIN -ine $env:COMPUTERNAME -or
    (Get-CimInstance Win32_ComputerSystem).Manufacturer -notmatch 'VMware') {throw 'Lab guest required'}
$source='C:\Lab\TidyPet-fixtures\source'
$desktop=[Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)
if ($desktop -ine (Join-Path $env:USERPROFILE 'Desktop') -and $desktop -ine 'X:\TidyPetLab\Desktop') {throw 'Unexpected desktop'}
foreach($folder in @($desktop,$source)){
  if ((Get-Item -LiteralPath $folder -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {throw 'Refusing linked directory'}
}
$visible=@(Get-ChildItem -LiteralPath $desktop -Force | Where-Object {$_.Name -notin 'desktop.ini','Microsoft Edge.lnk'})
if($visible.Count){throw 'A fresh lab desktop is required'}
$data=[IO.File]::ReadAllText('C:\Lab\TidyPet-fixtures\inputs.json')|ConvertFrom-Json
if($data.records.Count -ne 38 -or $data.links.Count -ne 3){throw 'Unexpected inventory'}
foreach($r in $data.records){
  $full=[IO.Path]::GetFullPath((Join-Path $source $r.name))
  if(!$full.StartsWith($source+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Unexpected path'}
  if((Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash -ine $r.sha256){throw 'Input checksum mismatch'}
}
foreach($r in $data.records){
  $dest=Join-Path $desktop $r.name
  [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest))|Out-Null
  [IO.File]::Copy((Join-Path $source $r.name),$dest,$false)
}
$edge=Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Microsoft\Edge\Application\msedge.exe'
$targets=@("$env:windir\System32\notepad.exe","$env:windir\explorer.exe",$edge)
$shell=New-Object -ComObject WScript.Shell
for ($i=0;$i -lt $targets.Count;$i++){
  $file=Join-Path $desktop ($data.links[$i]+'.lnk')
  if(!(Test-Path -LiteralPath $targets[$i] -PathType Leaf) -or (Test-Path -LiteralPath $file)){throw 'Shortcut unavailable'}
  $link=$shell.CreateShortcut($file)
  $link.TargetPath=$targets[$i]
  $link.Save()
}
Write-Output 'Fixture checksums verified. Added 35 files, 3 directories and 3 system shortcuts.'
