# Deliberately irregular starting grid, restricted to the offline fixture VM.
[CmdletBinding()]
param([switch]$Disposable)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if (!$Disposable -or $env:COMPUTERNAME -notin 'TIDYPET-W10','TIDYPET-W11' -or
    $env:USERNAME -notin 'TidyPetLab','小橘测试' -or $env:USERDOMAIN -ine $env:COMPUTERNAME -or
    (Get-CimInstance Win32_ComputerSystem).Manufacturer -notmatch 'VMware') {throw 'Dedicated VMware guest required'}
$desktop=[Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)
if ($desktop -ine (Join-Path $env:USERPROFILE 'Desktop') -and $desktop -ine 'X:\TidyPetLab\Desktop') {throw 'Unexpected desktop'}
$data=[IO.File]::ReadAllText('C:\Lab\TidyPet-fixtures\inputs.json')|ConvertFrom-Json
if($data.records.Count -ne 38 -or $data.links.Count -ne 3){throw 'Unexpected inventory'}
foreach($r in $data.records){
  $f=[IO.Path]::GetFullPath((Join-Path $desktop $r.name))
  if(!$f.StartsWith($desktop+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Unexpected path'}
  if((Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash -ine $r.sha256){throw 'Only synthetic files allowed'}
}
$helper='C:\Lab\desktop-icons.exe'
$raw=& $helper read
if ($LASTEXITCODE -ne 0) {throw 'Cannot read Explorer'}
$view=$raw|ConvertFrom-Json
if ($view.desktop -ine $desktop -or $view.automatic -or !$view.snap -or $view.icons.Count -ne 42 -or
   $view.screens.Count -ne 1 -or $view.screens[0].right -ne 1920 -or $view.screens[0].left -ne 0 -or
   $view.screens[0].top -ne 0 -or $view.screens[0].bottom -notin 1032,1040 -or
   $view.dx -ne 76 -or $view.dy -notin 100,101 -or $view.size -ne 48) {throw 'Requires a verified 1080p lab grid'}
# Use the Explorer pitch observed in this guest. The two lab images have distinct row spacing.
$first=@($view.icons|Where-Object {$_.x -eq 14 -and $_.y -eq 2})
if($first.Count -ne 1){throw 'Missing grid anchor'}
$slots=@('5,7','17,4','6,0','11,3','4,6','19,1','20,2','8,0','15,7','4,0',
 '6,8','2,6','18,5','12,1','2,2','5,2','18,0','20,6','14,1','3,3',
 '16,2','14,4','3,8','9,1','18,8','21,3','7,3','13,7','8,5','10,6',
 '22,1','6,4','2,1','22,4','9,8')
$lines=@($raw)
$t=0
for($i=0;$i -lt $view.icons.Count;$i++){
  $icon=$view.icons[$i]
  if($icon.directory -or !$icon.key.StartsWith($desktop+'\',[StringComparison]::OrdinalIgnoreCase) -or $icon.key.EndsWith('.lnk')){continue}
  $col,$row=$slots[$t++].Split(',')
  $x=$first[0].x+$view.dx*[int]$col
  $y=$first[0].y+$view.dy*[int]$row
  $fixed=@($view.icons | Where-Object {
    $_.x -eq $x -and $_.y -eq $y -and ($_.directory -or $_.key.EndsWith('.lnk') -or !$_.key.StartsWith($desktop+'\',[StringComparison]::OrdinalIgnoreCase))
  })
  if($fixed.Count){throw 'Protected Explorer item occupies a requested test position'}
  $lines+="$i $x $y"
}
if($t -ne 35 -or ($slots|Sort-Object -Unique).Count -ne 35){throw 'Invalid target grid'}
$lines|& $helper write
if($LASTEXITCODE -ne 0){throw 'Explorer did not accept the fresh view'}
