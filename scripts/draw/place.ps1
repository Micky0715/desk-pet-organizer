# Place ONLY the generated demo documents, in the dedicated guest.
[CmdletBinding()]
param([switch]$Disposable,[string]$Fixture='C:\Lab\draw-report.zip')
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if (!$Disposable -or $env:COMPUTERNAME -notin 'TIDYPET-W10','TIDYPET-W11' -or
    $env:USERNAME -ne 'TidyPetLab' -or $env:USERDOMAIN -ine $env:COMPUTERNAME -or
    (Get-CimInstance Win32_ComputerSystem).Manufacturer -notmatch 'VMware') {throw 'Disposable VMware test account required'}
$desktop=[Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)
if ($desktop -ine (Join-Path $env:USERPROFILE 'Desktop') -and $desktop -ine 'X:\TidyPetLab\Desktop') {throw 'Unexpected desktop'}
$slots=@{
  '00 项目手册.pdf'=@(6,5)
  '图表 01.png'=@(4,3)
  '图表 02.png'=@(6,2)
  '图表 03.png'=@(8,3)
  '图表 04.png'=@(10,2)
  '桌宠整理'=@(11,6)
}
$items=@(Get-ChildItem -LiteralPath $desktop -Force|Where-Object Name -ne 'desktop.ini')
if ($items.Count -ne 6 -or @($items|Where-Object {
  $_.Name -notin $slots.Keys -or ($_.Attributes -band [IO.FileAttributes]::ReparsePoint)
}).Count) {throw 'Requires just the disposable fixture set'}
if (@(Get-ChildItem -LiteralPath (Join-Path $desktop '桌宠整理') -Force|Where-Object Name -ne 'desktop.ini').Count) {
  throw 'Use the empty demo destination'
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=[IO.Compression.ZipFile]::OpenRead($Fixture)
try {
  if ($archive.Entries.Count -ne 5) {throw 'Expected the ZIP created by fixtures.py'}
  foreach($name in $slots.Keys){
    if($name -eq '桌宠整理'){continue}
    $entry=$archive.GetEntry($name)
    if(!$entry -or $entry.Length -gt 10485760){throw 'Unexpected demo archive'}
    $source=$entry.Open()
    $hash=[Security.Cryptography.SHA256]::Create()
    try { $expected=[BitConverter]::ToString($hash.ComputeHash($source)).Replace('-','') }
    finally { $hash.Dispose();$source.Dispose() }
    if((Get-FileHash -LiteralPath (Join-Path $desktop $name)).Hash -ine $expected){throw 'Not the demo files'}
  }
} finally { $archive.Dispose() }
$helper='C:\Lab\desktop-icons.exe'
$raw=& $helper read
if($LASTEXITCODE -ne 0){throw 'Cannot read Explorer'}
$view=$raw|ConvertFrom-Json
if($view.desktop -ine $desktop -or $view.automatic -or !$view.snap -or $view.icons.Count -ne 7 -or
    $view.screens.Count -ne 1 -or $view.screens[0].left -ne 0 -or $view.screens[0].top -ne 0){
  throw 'Requires one clean, manual, grid-aligned screen'
}
$anchor=@($view.icons | Where-Object {$_.key -eq '::{645FF040-5081-101B-9F08-00AA002F954E}'})
if ($anchor.Count -ne 1 -or $anchor[0].x -gt $view.dx -or $anchor[0].y -gt $view.dy){
  throw 'Recycle Bin must be at the grid origin'
}
$lines=@($raw)
for($i=0;$i -lt $view.icons.Count;$i++){
  $key=$view.icons[$i].key
  if($key -eq $anchor[0].key){continue}
  $name=[IO.Path]::GetFileName($key)
  if($key -ine (Join-Path $desktop $name) -or !$slots.ContainsKey($name)){throw 'Unexpected shell item'}
  $col,$row=$slots[$name]
  $x=$anchor[0].x+$view.dx*$col
  $y=$anchor[0].y+$view.dy*$row
  if($x+$view.dx -ge $view.screens[0].right -or $y+$view.dy -ge $view.screens[0].bottom){throw 'Not enough desktop space'}
  $lines+="$i $x $y"
}
$lines | & $helper write
if($LASTEXITCODE -ne 0){throw 'Explorer rejected this view'}
