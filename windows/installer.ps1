# Rosetta - Installer für Windows
# Ein normales Windows-Fenster: Ordner wählen, installieren, fertig. Keine Administratorrechte, nichts aus dem Internet.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$setupDir   = Split-Path -Parent $MyInvocation.MyCommand.Path
$appName    = 'Rosetta'
$appVersion = '2.0'
$regPath    = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Rosetta'
$iconFile   = Join-Path $setupDir 'rosetta.ico'

function Find-Browser {
    $candidates = @(
        (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe')
    )
    foreach ($c in $candidates) { if ($c -and (Test-Path $c)) { return $c } }
    return $null
}

function New-Shortcut([string]$lnkPath, [string]$target, [string]$arguments, [string]$icon, [string]$workDir) {
    $shell = New-Object -ComObject WScript.Shell
    $lnk = $shell.CreateShortcut($lnkPath)
    $lnk.TargetPath = $target
    $lnk.Arguments = $arguments
    $lnk.WorkingDirectory = $workDir
    $lnk.IconLocation = "$icon,0"
    $lnk.Description = 'Rosetta: Abläufe, Tools, Regeln und Vorlagen'
    $lnk.Save()
}

# earlier installation? Then offer the same folder (update keeps all data)
$defaultDir = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Rosetta'
$isUpdate = $false
if (Test-Path $regPath) {
    $prev = (Get-ItemProperty -Path $regPath -ErrorAction SilentlyContinue).InstallLocation
    if ($prev) { $defaultDir = $prev; $isUpdate = $true }
}

# ---------- Window ----------
$form = New-Object System.Windows.Forms.Form
$form.Text = 'Rosetta installieren'
$form.ClientSize = New-Object System.Drawing.Size(560, 360)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.Font = New-Object System.Drawing.Font('Segoe UI', 10)
$form.BackColor = [System.Drawing.Color]::White
if (Test-Path $iconFile) { $form.Icon = New-Object System.Drawing.Icon($iconFile) }

$title = New-Object System.Windows.Forms.Label
$title.Text = 'Rosetta installieren'
$title.Font = New-Object System.Drawing.Font('Segoe UI Semibold', 15)
$title.Location = New-Object System.Drawing.Point(24, 18)
$title.AutoSize = $true
$form.Controls.Add($title)

$intro = New-Object System.Windows.Forms.Label
$intro.Text = "Wähle, wo Rosetta und deine Daten liegen sollen. Es werden keine Administratorrechte benötigt und nichts aus dem Internet geladen."
if ($isUpdate) { $intro.Text = "Rosetta ist schon installiert. Es wird aktualisiert, deine Vorlagen, Prompts und Tabellen bleiben dabei unverändert." }
$intro.Location = New-Object System.Drawing.Point(24, 58)
$intro.Size = New-Object System.Drawing.Size(512, 44)
$form.Controls.Add($intro)

$pathLabel = New-Object System.Windows.Forms.Label
$pathLabel.Text = 'Installationsordner'
$pathLabel.Location = New-Object System.Drawing.Point(24, 112)
$pathLabel.AutoSize = $true
$form.Controls.Add($pathLabel)

$pathBox = New-Object System.Windows.Forms.TextBox
$pathBox.Text = $defaultDir
$pathBox.Location = New-Object System.Drawing.Point(24, 136)
$pathBox.Size = New-Object System.Drawing.Size(396, 26)
$form.Controls.Add($pathBox)

$browse = New-Object System.Windows.Forms.Button
$browse.Text = 'Durchsuchen …'
$browse.Location = New-Object System.Drawing.Point(428, 134)
$browse.Size = New-Object System.Drawing.Size(108, 30)
$browse.Add_Click({
    $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
    $dlg.Description = 'Ordner für Rosetta wählen. Darin wird ein Unterordner „Rosetta“ angelegt.'
    $dlg.ShowNewFolderButton = $true
    if ($dlg.ShowDialog($form) -eq [System.Windows.Forms.DialogResult]::OK) {
        $sel = $dlg.SelectedPath
        if ((Split-Path -Leaf $sel) -ieq 'Rosetta') { $pathBox.Text = $sel } else { $pathBox.Text = Join-Path $sel 'Rosetta' }
    }
})
$form.Controls.Add($browse)

$cbDesktop = New-Object System.Windows.Forms.CheckBox
$cbDesktop.Text = 'Verknüpfung auf dem Desktop'
$cbDesktop.Checked = $true
$cbDesktop.Location = New-Object System.Drawing.Point(24, 178)
$cbDesktop.AutoSize = $true
$form.Controls.Add($cbDesktop)

$cbStart = New-Object System.Windows.Forms.CheckBox
$cbStart.Text = 'Eintrag im Startmenü'
$cbStart.Checked = $true
$cbStart.Location = New-Object System.Drawing.Point(24, 206)
$cbStart.AutoSize = $true
$form.Controls.Add($cbStart)

$cbLaunch = New-Object System.Windows.Forms.CheckBox
$cbLaunch.Text = 'Rosetta nach der Installation starten'
$cbLaunch.Checked = $true
$cbLaunch.Location = New-Object System.Drawing.Point(24, 234)
$cbLaunch.AutoSize = $true
$form.Controls.Add($cbLaunch)

$status = New-Object System.Windows.Forms.Label
$status.Text = ''
$status.ForeColor = [System.Drawing.Color]::DimGray
$status.Location = New-Object System.Drawing.Point(24, 272)
$status.Size = New-Object System.Drawing.Size(512, 22)
$form.Controls.Add($status)

$install = New-Object System.Windows.Forms.Button
$install.Text = 'Installieren'
if ($isUpdate) { $install.Text = 'Aktualisieren' }
$install.Location = New-Object System.Drawing.Point(316, 308)
$install.Size = New-Object System.Drawing.Size(120, 34)
$form.Controls.Add($install)
$form.AcceptButton = $install

$cancel = New-Object System.Windows.Forms.Button
$cancel.Text = 'Abbrechen'
$cancel.Location = New-Object System.Drawing.Point(446, 308)
$cancel.Size = New-Object System.Drawing.Size(90, 34)
$cancel.Add_Click({ $form.Close() })
$form.Controls.Add($cancel)
$form.CancelButton = $cancel

# ---------- Installation ----------
$install.Add_Click({
    $dir = $pathBox.Text.Trim()
    if (-not $dir -or -not [System.IO.Path]::IsPathRooted($dir)) {
        [System.Windows.Forms.MessageBox]::Show($form, 'Bitte einen vollständigen Ordnerpfad angeben, z. B. C:\Users\Name\Documents\Rosetta.', 'Rosetta', 'OK', 'Warning') | Out-Null
        return
    }
    $browser = Find-Browser
    if (-not $browser) {
        [System.Windows.Forms.MessageBox]::Show($form, 'Microsoft Edge oder Google Chrome wurde nicht gefunden. Rosetta braucht einen der beiden Browser.', 'Rosetta', 'OK', 'Warning') | Out-Null
        return
    }
    $install.Enabled = $false; $cancel.Enabled = $false; $browse.Enabled = $false
    try {
        $status.Text = 'Dateien werden kopiert …'; $form.Refresh()
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
        foreach ($f in @('rosetta.html', 'rosetta.ico', 'deinstallieren.ps1')) {
            Copy-Item -Path (Join-Path $setupDir $f) -Destination (Join-Path $dir $f) -Force
        }
        # AI connection (optional): MCP server and a ready-to-paste configuration with the real paths
        $mcpSrc = Join-Path $setupDir 'mcp\rosetta_mcp.py'
        if (Test-Path $mcpSrc) {
            $mcpDir = Join-Path $dir 'mcp'
            New-Item -ItemType Directory -Force -Path $mcpDir | Out-Null
            Copy-Item -Path $mcpSrc -Destination (Join-Path $mcpDir 'rosetta_mcp.py') -Force
            $py = (Get-Command py -ErrorAction SilentlyContinue), (Get-Command python -ErrorAction SilentlyContinue) | Where-Object { $_ -and $_.Source -notlike '*WindowsApps*' } | Select-Object -First 1
            $pyCmd = if ($py) { $py.Source } else { 'python' }
            $cfg = @{ mcpServers = @{ rosetta = @{ command = $pyCmd; args = @((Join-Path $mcpDir 'rosetta_mcp.py'), '--daten', (Join-Path $dir 'daten')) } } }
            [System.IO.File]::WriteAllText((Join-Path $mcpDir 'mcp-konfiguration.json'), ($cfg | ConvertTo-Json -Depth 6), (New-Object System.Text.UTF8Encoding($false)))
        }
        $readme = Join-Path (Split-Path -Parent $setupDir) 'LIESMICH.txt'
        if (Test-Path $readme) { Copy-Item -Path $readme -Destination (Join-Path $dir 'LIESMICH.txt') -Force }

        # data folder: starter data only where nothing exists yet; existing data is never overwritten
        $status.Text = 'Datenordner wird vorbereitet …'; $form.Refresh()
        $dataDir = Join-Path $dir 'daten'
        $srcData = Join-Path $setupDir 'daten'
        foreach ($sub in @('tools', 'vorlagen', 'prompts', 'schnellzugriffe', 'einstellungen', 'tabellen', 'aufgaben', 'protokolle', 'abwesenheiten', 'ablaeufe', 'auftraege', 'vorschlaege', 'anhaenge', 'archiv', 'export')) {
            $target = Join-Path $dataDir $sub
            $hadFiles = (Test-Path $target) -and ((Get-ChildItem -Path $target -File -ErrorAction SilentlyContinue | Measure-Object).Count -gt 0)
            New-Item -ItemType Directory -Force -Path $target | Out-Null
            $src = Join-Path $srcData $sub
            if (-not $hadFiles -and (Test-Path $src)) {
                Get-ChildItem -Path $src -File | ForEach-Object { Copy-Item -Path $_.FullName -Destination (Join-Path $target $_.Name) }
            }
        }
        Get-ChildItem -Path $dir -Recurse -File -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue

        # shortcuts: Rosetta opens as its own window without address bar
        $status.Text = 'Verknüpfungen werden angelegt …'; $form.Refresh()
        $html = Join-Path $dir 'rosetta.html'
        $url = (New-Object System.Uri($html)).AbsoluteUri + '#daten=' + [System.Uri]::EscapeDataString($dataDir)
        $arguments = '--app="' + $url + '"'
        $icon = Join-Path $dir 'rosetta.ico'
        $startLnk = Join-Path ([Environment]::GetFolderPath('Programs')) 'Rosetta.lnk'
        $deskLnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Rosetta.lnk'
        if ($cbStart.Checked) { New-Shortcut $startLnk $browser $arguments $icon $dir } elseif (Test-Path $startLnk) { Remove-Item $startLnk -Force }
        if ($cbDesktop.Checked) { New-Shortcut $deskLnk $browser $arguments $icon $dir } elseif (Test-Path $deskLnk) { Remove-Item $deskLnk -Force }

        # entry under Settings > Apps, so it can be removed like any other program
        New-Item -Path $regPath -Force | Out-Null
        $uninstall = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + (Join-Path $dir 'deinstallieren.ps1') + '"'
        Set-ItemProperty -Path $regPath -Name 'DisplayName' -Value $appName
        Set-ItemProperty -Path $regPath -Name 'DisplayVersion' -Value $appVersion
        Set-ItemProperty -Path $regPath -Name 'Publisher' -Value 'Rosetta'
        Set-ItemProperty -Path $regPath -Name 'InstallLocation' -Value $dir
        Set-ItemProperty -Path $regPath -Name 'DisplayIcon' -Value $icon
        Set-ItemProperty -Path $regPath -Name 'UninstallString' -Value $uninstall
        Set-ItemProperty -Path $regPath -Name 'NoModify' -Value 1 -Type DWord
        Set-ItemProperty -Path $regPath -Name 'NoRepair' -Value 1 -Type DWord
        Set-ItemProperty -Path $regPath -Name 'LaunchCommand' -Value ('"' + $browser + '" ' + $arguments)

        $status.Text = 'Fertig.'
        $msg = "Rosetta ist installiert.`r`n`r`nBeim ersten Start klickst du einmal auf `„Datenordner verbinden`“ und wählst diesen Ordner:`r`n$dataDir"
        if ($isUpdate) { $msg = "Rosetta ist aktualisiert. Deine Daten in`r`n$dataDir`r`nsind unverändert." }
        [System.Windows.Forms.MessageBox]::Show($form, $msg, 'Rosetta', 'OK', 'Information') | Out-Null
        if ($cbLaunch.Checked) { Start-Process -FilePath $browser -ArgumentList $arguments }
        $form.Close()
    }
    catch {
        $status.Text = ''
        [System.Windows.Forms.MessageBox]::Show($form, "Die Installation hat nicht geklappt:`r`n" + $_.Exception.Message, 'Rosetta', 'OK', 'Error') | Out-Null
        $install.Enabled = $true; $cancel.Enabled = $true; $browse.Enabled = $true
    }
})

[void]$form.ShowDialog()
