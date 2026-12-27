# Read-only Windows guest probe. Never run this against a personal profile.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][ValidatePattern('^[a-zA-Z0-9-]+$')][string]$Label)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$machine=Get-CimInstance -ClassName Win32_ComputerSystem
if ($env:COMPUTERNAME -notin 'TIDYPET-W10','TIDYPET-W11' -or
    $machine.Manufacturer -notmatch 'VMware' -or
    $env:USERNAME -notin 'TidyPetLab','小橘测试' -or $env:USERDOMAIN -ine $env:COMPUTERNAME) {
  throw 'Requires the disposable VMware guest and its local test account.'
}
$desktop=[Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)
$expected=Join-Path $env:USERPROFILE 'Desktop'
if ($desktop -ine $expected -and $desktop -ine 'X:\TidyPetLab\Desktop') {throw 'Unexpected desktop'}
$base=Join-Path $env:LOCALAPPDATA 'TidyPetLabEvidence'
[IO.Directory]::CreateDirectory($base)|Out-Null
$output=Join-Path $base ($Label+'-manifest.json')
if(Test-Path -LiteralPath $output){throw 'Evidence label already exists'}
$helper='C:\Lab\desktop-icons.exe'
$os=Get-CimInstance -ClassName Win32_OperatingSystem
function Read-TidyPetLayout {
  $raw=& $helper read
  if ($LASTEXITCODE -ne 0) {throw 'Shell read failed'}
  $snapshot=$raw|ConvertFrom-Json
  if ($snapshot.desktop -ine $desktop) {throw 'Known folder and Shell paths disagree'}
  return $snapshot
}
function Get-TidyPetEntries([string]$Folder) {
  if ((Get-Item -LiteralPath $Folder -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {throw 'Unexpected reparse point'}
  foreach ($object in Get-ChildItem -LiteralPath $Folder -Force | Sort-Object Name) {
    if ($object.Attributes -band [IO.FileAttributes]::ReparsePoint) {throw 'Unexpected reparse point'}
    $file=[ordered]@{absolute=$object.FullName; relative=$object.FullName.Substring($desktop.Length+1); directory=$object.PSIsContainer
      created=$object.CreationTimeUtc.ToString('o'); modified=$object.LastWriteTimeUtc.ToString('o')
      size=0; sha256=$null; error=$null}
    if (!$object.PSIsContainer) {
      $file.size=$object.Length
      try {$file.sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $object.FullName -ErrorAction Stop).Hash}
      catch {$file.error=$_.Exception.GetType().Name}
    }
    [pscustomobject]$file
    if ($object.PSIsContainer) {Get-TidyPetEntries $object.FullName}
  }
}
$entries=@(Get-TidyPetEntries $desktop)
$stable=$false
$prev=$null
for ($attempt=1; $attempt -le 12; $attempt++) {
  $layout=Read-TidyPetLayout
  $latest=$layout|ConvertTo-Json -Compress -Depth 7
  if ($latest -ceq $prev) {$stable=$true; break}
  $prev=$latest
  Start-Sleep -Milliseconds 460
}
foreach ($icon in $layout.icons) {
  $x=$icon.x+$layout.size/2
  $y=$icon.y+$layout.size/2
  $screen=@($layout.screens | Where-Object {$_.left -le $x -and $x -lt $_.right -and $_.top -le $y -and $y -lt $_.bottom})
  $monitor=if($screen.Count){$screen[0].id}else{$null}
  $icon | Add-Member -MemberType NoteProperty -Name monitor -Value $monitor
}
$scale=Get-ItemProperty -LiteralPath 'HKCU:\Control Panel\Desktop\WindowMetrics' -Name AppliedDPI -ErrorAction SilentlyContinue
# WindowMetrics.AppliedDPI can remain at the previous sign-in value. Read
# each virtual device in physical coordinates from this thread only.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class GuestMonitorDpi {
    [StructLayout(LayoutKind.Sequential)] struct Pt { public int x, y; }
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(Pt point, uint flags);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr h,int type,out uint x,out uint y);
    public static uint Query(int x,int y) {
        var old=SetThreadDpiAwarenessContext(new IntPtr(-4));
        if(old==IntPtr.Zero)throw new Exception("DPI awareness unavailable");
        try {
            var h=MonitorFromPoint(new Pt{x=x,y=y},0);
            uint dx,dy;
            if(h==IntPtr.Zero||GetDpiForMonitor(h,0,out dx,out dy)!=0||dx!=dy)
                throw new Exception("No verified DPI");
            return dx;
        } finally { SetThreadDpiAwarenessContext(old); }
    }
}
'@
$actualDpi=@(foreach($display in $layout.screens) {
  $x=$layout.origin.x+$display.left+5
  $y=$layout.origin.y+$display.top+5
  [ordered]@{id=$display.id;dpi=[GuestMonitorDpi]::Query($x,$y)}
})
$record=[ordered]@{monitorDpi=$actualDpi;time=[DateTime]::UtcNow.ToString('o');build=$os.BuildNumber;edition=$os.Caption;label=$Label;
  dpi=if($scale){$scale.AppliedDPI}else{$null}; stable=$stable; layout=$layout; entries=$entries;
  fileCount=@($entries|Where-Object {!$_.directory}).Count; directoryCount=@($entries|Where-Object {$_.directory}).Count}
[IO.File]::WriteAllText($output,($record|ConvertTo-Json -Depth 8),[Text.UTF8Encoding]::new($false))
Write-Output ($Label+' '+$record.fileCount+' files, '+$layout.icons.Count+' icons, stable '+$stable)
