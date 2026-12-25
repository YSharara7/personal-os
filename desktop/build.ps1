# Builds PersonalOS, installs it for the current user and adds a Start menu shortcut.
# Your data is in %LOCALAPPDATA%\PersonalOS and is not touched.
param([switch]$NoInstall)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$target = "$env:LOCALAPPDATA\Programs\PersonalOS"

function Assert-Success($step) { if ($LASTEXITCODE -ne 0) { throw "$step failed" } }

pnpm --dir "$root\web" install --frozen-lockfile
Assert-Success 'Installing web packages'
pnpm --dir "$root\web" build
Assert-Success 'Building the interface'

uv run --project "$root\backend" pyinstaller --noconfirm --log-level WARN --windowed --name PersonalOS `
    --icon "$root\desktop\icon.ico" `
    --distpath "$root\desktop\dist" --workpath "$root\desktop\build" --specpath "$root\desktop\build" `
    --paths "$root\backend" `
    --add-data "$root\backend\migrations;migrations" `
    --add-data "$root\web\dist;web" `
    "$root\desktop\main.py"
Assert-Success 'Packaging the app'
if ($NoInstall) { return }

if (Get-Process PersonalOS -ErrorAction SilentlyContinue) { throw 'Close PersonalOS, then run this again.' }
robocopy "$root\desktop\dist\PersonalOS" $target /MIR /NJH /NJS /NDL /NFL /NP
if ($LASTEXITCODE -ge 8) { throw 'Copying the app failed' }  # robocopy uses 0-7 for success

$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut("$([Environment]::GetFolderPath('Programs'))\PersonalOS.lnk")
$shortcut.TargetPath = "$target\PersonalOS.exe"
$shortcut.Save()
Write-Output "Installed. Open PersonalOS from the Start menu."
exit 0
