# Installs the finished .exe quietly, then says where it went.
param([switch]$Remove)
$d = "$env:LOCALAPPDATA\Programs\untitled-ranch-game-desktop"
if ($Remove) { $u = Get-ChildItem $d -Filter 'Uninstall*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1; if ($u) { Start-Process $u.FullName -ArgumentList '/S' -Wait; Start-Sleep 4 }; "left behind: $(Test-Path "$d\Untitled Ranch Game.exe")"; return }
$t = Get-Date; Start-Process "$PSScriptRoot\..\release\UntitledRanchGame-Windows-x64.exe" -ArgumentList '/S' -Wait; "installed in $([int]((Get-Date) - $t).TotalSeconds) s"; Get-ChildItem $d -Filter *.exe | ForEach-Object { $_.FullName }; Test-Path "$([Environment]::GetFolderPath('Desktop'))\Untitled Ranch Game.lnk"
