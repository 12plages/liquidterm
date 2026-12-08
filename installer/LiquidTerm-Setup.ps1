Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$form = New-Object System.Windows.Forms.Form
$form.Text = "LiquidTerm — Obsidian Edition Setup"
$form.Size = New-Object System.Drawing.Size(540, 380)
$form.StartPosition = "CenterScreen"
$form.FormBorderStyle = "FixedDialog"
$form.MaximizeBox = $false
$form.BackColor = [System.Drawing.Color]::FromArgb(10, 11, 14)
$form.ForeColor = [System.Drawing.Color]::FromArgb(241, 243, 247)

$title = New-Object System.Windows.Forms.Label
$title.Text = "LIQUIDTERM — OBSIDIAN EDITION"
$title.Font = New-Object System.Drawing.Font("Segoe UI", 14, [System.Drawing.FontStyle]::Bold)
$title.Location = New-Object System.Drawing.Point(28, 24)
$title.AutoSize = $true
$form.Controls.Add($title)

$sub = New-Object System.Windows.Forms.Label
$sub.Text = "by busyamessenger  •  Rust + Tauri 2 + ConPTY + AI Agent"
$sub.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)
$sub.ForeColor = [System.Drawing.Color]::FromArgb(154, 162, 178)
$sub.Location = New-Object System.Drawing.Point(28, 56)
$sub.AutoSize = $true
$form.Controls.Add($sub)

$lblDir = New-Object System.Windows.Forms.Label
$lblDir.Text = "Папка установки:"
$lblDir.Location = New-Object System.Drawing.Point(28, 100)
$lblDir.AutoSize = $true
$form.Controls.Add($lblDir)

$txtDir = New-Object System.Windows.Forms.TextBox
$txtDir.Text = "$env:LOCALAPPDATA\Programs\LiquidTerm"
$txtDir.Location = New-Object System.Drawing.Point(28, 124)
$txtDir.Size = New-Object System.Drawing.Size(375, 26)
$txtDir.BackColor = [System.Drawing.Color]::FromArgb(21, 24, 33)
$txtDir.ForeColor = [System.Drawing.Color]::White
$form.Controls.Add($txtDir)

$btnBrowse = New-Object System.Windows.Forms.Button
$btnBrowse.Text = "Обзор..."
$btnBrowse.Location = New-Object System.Drawing.Point(412, 123)
$btnBrowse.Size = New-Object System.Drawing.Size(90, 26)
$btnBrowse.FlatStyle = "Flat"
$btnBrowse.BackColor = [System.Drawing.Color]::FromArgb(30, 34, 46)
$btnBrowse.ForeColor = [System.Drawing.Color]::White
$btnBrowse.Add_Click({
    $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
    if ($dlg.ShowDialog() -eq "OK") { $txtDir.Text = $dlg.SelectedPath }
})
$form.Controls.Add($btnBrowse)

$chkDesktop = New-Object System.Windows.Forms.CheckBox
$chkDesktop.Text = "Создать ярлык на Рабочем столе"
$chkDesktop.Checked = $true
$chkDesktop.Location = New-Object System.Drawing.Point(28, 168)
$chkDesktop.AutoSize = $true
$form.Controls.Add($chkDesktop)

$chkPath = New-Object System.Windows.Forms.CheckBox
$chkPath.Text = "Добавить LiquidTerm в PATH"
$chkPath.Checked = $true
$chkPath.Location = New-Object System.Drawing.Point(28, 198)
$chkPath.AutoSize = $true
$form.Controls.Add($chkPath)

$progress = New-Object System.Windows.Forms.ProgressBar
$progress.Location = New-Object System.Drawing.Point(28, 242)
$progress.Size = New-Object System.Drawing.Size(474, 14)
$form.Controls.Add($progress)

$status = New-Object System.Windows.Forms.Label
$status.Text = "Готово к установке"
$status.ForeColor = [System.Drawing.Color]::FromArgb(154, 162, 178)
$status.Location = New-Object System.Drawing.Point(28, 264)
$status.AutoSize = $true
$form.Controls.Add($status)

$btnInstall = New-Object System.Windows.Forms.Button
$btnInstall.Text = "Установить LiquidTerm"
$btnInstall.Location = New-Object System.Drawing.Point(322, 294)
$btnInstall.Size = New-Object System.Drawing.Size(180, 34)
$btnInstall.FlatStyle = "Flat"
$btnInstall.BackColor = [System.Drawing.Color]::FromArgb(228, 231, 239)
$btnInstall.ForeColor = [System.Drawing.Color]::FromArgb(10, 11, 14)
$btnInstall.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
$btnInstall.Add_Click({
    $src = Join-Path $PSScriptRoot "..\target\release\liquidterm.exe"
    if (-not (Test-Path $src)) { $src = Join-Path $PSScriptRoot "liquidterm.exe" }
    if (-not (Test-Path $src)) {
        [System.Windows.Forms.MessageBox]::Show("Файл liquidterm.exe не найден! Сначала выполните cargo build --release -p liquidterm.", "Ошибка")
        return
    }
    $dir = $txtDir.Text
    $progress.Value = 25
    $status.Text = "Копирование файлов..."
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $dest = Join-Path $dir "liquidterm.exe"
    Copy-Item -Force $src $dest

    $progress.Value = 65
    $status.Text = "Создание ярлыков..."
    $wsh = New-Object -ComObject WScript.Shell
    $startLnk = $wsh.CreateShortcut((Join-Path "$env:APPDATA\Microsoft\Windows\Start Menu\Programs" "LiquidTerm.lnk"))
    $startLnk.TargetPath = $dest
    $startLnk.WorkingDirectory = $dir
    $startLnk.Save()

    if ($chkDesktop.Checked) {
        $deskLnk = $wsh.CreateShortcut((Join-Path ([Environment]::GetFolderPath("Desktop")) "LiquidTerm.lnk"))
        $deskLnk.TargetPath = $dest
        $deskLnk.WorkingDirectory = $dir
        $deskLnk.Save()
    }

    if ($chkPath.Checked) {
        $p = [Environment]::GetEnvironmentVariable("Path", "User")
        if ($p -notlike "*$dir*") {
            [Environment]::SetEnvironmentVariable("Path", "$p;$dir", "User")
        }
    }

    $progress.Value = 100
    $status.Text = "Установка завершена!"
    Start-Process -FilePath $dest
    $form.Close()
})
$form.Controls.Add($btnInstall)

[void]$form.ShowDialog()
