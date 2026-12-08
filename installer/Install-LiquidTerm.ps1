<#
.SYNOPSIS
    LiquidTerm — Obsidian Edition Windows Installer
.DESCRIPTION
    Installs LiquidTerm to %LOCALAPPDATA%\Programs\LiquidTerm, creates Start Menu and Desktop shortcuts,
    and optionally adds LiquidTerm to User PATH.
#>
param(
    [string]$InstallDir = "$env:LOCALAPPDATA\Programs\LiquidTerm",
    [switch]$AddToPath = $true,
    [switch]$CreateDesktopShortcut = $true,
    [switch]$LaunchAfterInstall = $true
)

$ErrorActionPreference = "Stop"
$SourceExe = Join-Path $PSScriptRoot "..\target\release\liquidterm.exe"
if (-not (Test-Path $SourceExe)) {
    $SourceExe = Join-Path $PSScriptRoot "liquidterm.exe"
}
if (-not (Test-Path $SourceExe)) {
    throw "liquidterm.exe not found next to installer or in target\release."
}

Write-Host "=== LiquidTerm — Obsidian Edition Installer ===" -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
$DestExe = Join-Path $InstallDir "liquidterm.exe"
Copy-Item -Force $SourceExe $DestExe
Write-Host "Installed binary to $DestExe"

$WshShell = New-Object -ComObject WScript.Shell
$StartMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
$StartShortcut = $WshShell.CreateShortcut((Join-Path $StartMenuDir "LiquidTerm.lnk"))
$StartShortcut.TargetPath = $DestExe
$StartShortcut.WorkingDirectory = $InstallDir
$StartShortcut.Description = "LiquidTerm — Obsidian Edition"
$StartShortcut.Save()

if ($CreateDesktopShortcut) {
    $DesktopDir = [Environment]::GetFolderPath("Desktop")
    $DesktopShortcut = $WshShell.CreateShortcut((Join-Path $DesktopDir "LiquidTerm.lnk"))
    $DesktopShortcut.TargetPath = $DestExe
    $DesktopShortcut.WorkingDirectory = $InstallDir
    $DesktopShortcut.Description = "LiquidTerm — Obsidian Edition"
    $DesktopShortcut.Save()
    Write-Host "Created Desktop and Start Menu shortcuts."
}

if ($AddToPath) {
    $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
    if ($UserPath -notlike "*$InstallDir*") {
        [Environment]::SetEnvironmentVariable("Path", "$UserPath;$InstallDir", "User")
        Write-Host "Added $InstallDir to User PATH."
    }
}

Write-Host "Installation complete!" -ForegroundColor Green
if ($LaunchAfterInstall) {
    Start-Process -FilePath $DestExe
}
