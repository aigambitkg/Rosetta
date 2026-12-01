@echo off
rem Startet den Rosetta-Installer (ein normales Windows-Fenster). Keine Administratorrechte noetig.
start "" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0setup\installer.ps1"
