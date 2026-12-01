# Rosetta - Deinstallation (auch über Einstellungen > Apps erreichbar)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$regPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Rosetta'
$iconFile = Join-Path $dir 'rosetta.ico'

$form = New-Object System.Windows.Forms.Form
$form.Text = 'Rosetta entfernen'
$form.ClientSize = New-Object System.Drawing.Size(500, 250)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.Font = New-Object System.Drawing.Font('Segoe UI', 10)
$form.BackColor = [System.Drawing.Color]::White
if (Test-Path $iconFile) { $form.Icon = New-Object System.Drawing.Icon($iconFile) }

$text = New-Object System.Windows.Forms.Label
$text.Text = "Rosetta wird von diesem Rechner entfernt: Programmdateien, Verknüpfungen und der Eintrag unter Apps.`r`n`r`nDeine Daten im Ordner `„daten`“ bleiben erhalten, außer du wählst es unten aus.`r`n`r`nTipp: Vorher in Rosetta unter Speichern und Einstellungen die Kopie im Browser entfernen."
$text.Location = New-Object System.Drawing.Point(22, 18)
$text.Size = New-Object System.Drawing.Size(456, 120)
$form.Controls.Add($text)

$cbData = New-Object System.Windows.Forms.CheckBox
$cbData.Text = 'Auch meine Daten (Vorlagen, Prompts, Tabellen) löschen'
$cbData.Location = New-Object System.Drawing.Point(22, 146)
$cbData.AutoSize = $true
$form.Controls.Add($cbData)

$remove = New-Object System.Windows.Forms.Button
$remove.Text = 'Entfernen'
$remove.Location = New-Object System.Drawing.Point(270, 196)
$remove.Size = New-Object System.Drawing.Size(110, 34)
$form.Controls.Add($remove)

$cancel = New-Object System.Windows.Forms.Button
$cancel.Text = 'Abbrechen'
$cancel.Location = New-Object System.Drawing.Point(388, 196)
$cancel.Size = New-Object System.Drawing.Size(90, 34)
$cancel.Add_Click({ $form.Close() })
$form.Controls.Add($cancel)
$form.CancelButton = $cancel

$remove.Add_Click({
    if ($cbData.Checked) {
        $answer = [System.Windows.Forms.MessageBox]::Show($form, 'Deine Daten werden endgültig gelöscht. Wirklich fortfahren?', 'Rosetta', 'YesNo', 'Warning')
        if ($answer -ne [System.Windows.Forms.DialogResult]::Yes) { return }
    }
    try {
        foreach ($lnk in @((Join-Path ([Environment]::GetFolderPath('Programs')) 'Rosetta.lnk'), (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Rosetta.lnk'))) {
            if (Test-Path $lnk) { Remove-Item $lnk -Force }
        }
        if (Test-Path $regPath) { Remove-Item $regPath -Recurse -Force }
        foreach ($f in @('rosetta.html', 'rosetta.ico', 'LIESMICH.txt')) {
            $p = Join-Path $dir $f
            if (Test-Path $p) { Remove-Item $p -Force }
        }
        $mcp = Join-Path $dir 'mcp'
        if (Test-Path $mcp) { Remove-Item $mcp -Recurse -Force }
        if ($cbData.Checked) {
            $data = Join-Path $dir 'daten'
            if (Test-Path $data) { Remove-Item $data -Recurse -Force }
        }
        # this script and the folder (if empty) are removed right after the window closes
        $self = Join-Path $dir 'deinstallieren.ps1'
        $cleanup = '/c timeout /t 2 /nobreak >nul & del /q "' + $self + '" & rd "' + $dir + '"'
        Start-Process -FilePath 'cmd.exe' -ArgumentList $cleanup -WindowStyle Hidden
        $msg = 'Rosetta wurde entfernt.'
        if (-not $cbData.Checked) { $msg = "Rosetta wurde entfernt. Deine Daten liegen weiterhin in:`r`n" + (Join-Path $dir 'daten') }
        [System.Windows.Forms.MessageBox]::Show($form, $msg, 'Rosetta', 'OK', 'Information') | Out-Null
        $form.Close()
    }
    catch {
        [System.Windows.Forms.MessageBox]::Show($form, "Das Entfernen hat nicht geklappt:`r`n" + $_.Exception.Message, 'Rosetta', 'OK', 'Error') | Out-Null
    }
})

[void]$form.ShowDialog()
