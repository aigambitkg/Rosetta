; Rosetta für Windows: Setup-Programm (NSIS). Baut pakete/bauen.py, wenn makensis vorhanden ist.
; Installiert nur für den angemeldeten Benutzer: keine Administratorrechte, nichts aus dem Internet.
; Deine Daten liegen getrennt unter %USERPROFILE%\Rosetta\daten (ältere Versionen: Dokumente\Rosetta\daten)
; und bleiben bei Updates und beim Entfernen erhalten.
; Sprache: Deutsch auf einem deutschen Windows, sonst Englisch (vor der Installation gibt es noch keine in Rosetta gewählte Sprache).
Unicode true
SetCompressor /SOLID lzma
RequestExecutionLevel user
ManifestDPIAware true

!ifndef VERSION
  !define VERSION "0.0.0.0"
!endif
!ifndef SRC
  !define SRC "app"
!endif
!ifndef OUTFILE
  !define OUTFILE "Rosetta-Setup.exe"
!endif

!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Rosetta"

Name "Rosetta"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\Rosetta"
InstallDirRegKey HKCU "${UNKEY}" "InstallLocation"
BrandingText "Rosetta ${VERSION}"
VIProductVersion "${VERSION}"
VIAddVersionKey /LANG=1031 "ProductName" "Rosetta"
VIAddVersionKey /LANG=1031 "FileDescription" "Rosetta Setup"
VIAddVersionKey /LANG=1031 "CompanyName" "AI-Gambit"
VIAddVersionKey /LANG=1031 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1031 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1031 "LegalCopyright" "AI-Gambit"
VIAddVersionKey /LANG=1033 "ProductName" "Rosetta"
VIAddVersionKey /LANG=1033 "FileDescription" "Rosetta Setup"
VIAddVersionKey /LANG=1033 "CompanyName" "AI-Gambit"
VIAddVersionKey /LANG=1033 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1033 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1033 "LegalCopyright" "AI-Gambit"

!include "MUI2.nsh"
!include "FileFunc.nsh"
!define MUI_ICON "${SRC}\rosetta.ico"
!define MUI_UNICON "${SRC}\rosetta.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "$(T_WELCOME_TITLE)"
!define MUI_WELCOMEPAGE_TEXT "$(T_WELCOME_TEXT)"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Rosetta.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(T_RUN)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
; the first language is the fallback for every Windows that is neither German nor English
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "German"

LangString T_WELCOME_TITLE ${LANG_GERMAN} "Rosetta installieren"
LangString T_WELCOME_TITLE ${LANG_ENGLISH} "Install Rosetta"
LangString T_WELCOME_TEXT ${LANG_GERMAN} "Rosetta ist dein Arbeitsplatz mit eingebautem Standard: Abläufe, Tools und Regeln an einem Ort.$\r$\n$\r$\nDie Installation dauert unter einer Minute und braucht keine Administratorrechte. Deine Daten bleiben auf diesem Rechner."
LangString T_WELCOME_TEXT ${LANG_ENGLISH} "Rosetta is your workplace with the standard built in: workflows, tools and rules in one place.$\r$\n$\r$\nInstalling takes less than a minute and needs no administrator rights. Your data stays on this computer."
LangString T_RUN ${LANG_GERMAN} "Rosetta jetzt starten"
LangString T_RUN ${LANG_ENGLISH} "Start Rosetta now"
LangString T_RUNNING ${LANG_GERMAN} "Rosetta läuft noch. Bitte schließe Rosetta und klicke auf Wiederholen."
LangString T_RUNNING ${LANG_ENGLISH} "Rosetta is still running. Please close Rosetta and click Retry."
LangString T_WIPE ${LANG_GERMAN} "Sollen auch deine Rosetta-Daten gelöscht werden?$\r$\n$\r$\nRosetta\daten in deinem Benutzerordner und Dokumente\Rosetta (Abläufe, Vorlagen, Aufgaben, Notizen, Freigabe-Protokoll)$\r$\n$\r$\nIm Zweifel auf Nein klicken, dann bleibt alles erhalten."
LangString T_WIPE ${LANG_ENGLISH} "Should your Rosetta data be deleted as well?$\r$\n$\r$\nRosetta\daten in your user folder and Documents\Rosetta (workflows, templates, tasks, notes, approval log)$\r$\n$\r$\nIf in doubt click No, then everything is kept."

Section "Rosetta"
  ; a running Rosetta keeps its files locked; ask to close it first
  StrCpy $1 0
  retry:
  IfFileExists "$INSTDIR\Rosetta.exe" 0 go
  ClearErrors
  FileOpen $0 "$INSTDIR\Rosetta.exe" a
  IfErrors locked
  FileClose $0
  Goto go
  locked:
  ; automatic update (/S): Rosetta closes itself right after starting the setup, so wait up to 30 seconds
  IfSilent 0 ask
  IntOp $1 $1 + 1
  IntCmp $1 60 0 0 ask
  Sleep 500
  Goto retry
  ask:
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(T_RUNNING)" /SD IDCANCEL IDRETRY retry
  Abort
  go:
  SetOutPath "$INSTDIR"
  ; the program is replaced completely on every update, the seed data only serves new data folders
  RMDir /r "$INSTDIR\daten"
  RMDir /r "$INSTDIR\mcp"
  RMDir /r "$INSTDIR\dokumente"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR\Rosetta entfernen.exe"
  CreateShortcut "$SMPROGRAMS\Rosetta.lnk" "$INSTDIR\Rosetta.exe" "" "$INSTDIR\rosetta.ico" 0
  CreateShortcut "$DESKTOP\Rosetta.lnk" "$INSTDIR\Rosetta.exe" "" "$INSTDIR\rosetta.ico" 0
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "Rosetta"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "AI-Gambit"
  WriteRegStr HKCU "${UNKEY}" "URLInfoAbout" "https://rosetta.ing"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\rosetta.ico"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Rosetta entfernen.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
SectionEnd

; after an automatic update (Rosetta starts the setup with /S /NEUSTART) Rosetta opens again by itself
Function .onInstSuccess
  IfSilent 0 done
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/NEUSTART" $1
  IfErrors done
  Exec '"$INSTDIR\Rosetta.exe"'
  done:
FunctionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\Rosetta.lnk"
  Delete "$DESKTOP\Rosetta.lnk"
  RMDir /r "$INSTDIR"
  ; browser cache of the app windows (no personal files)
  RMDir /r "$LOCALAPPDATA\Rosetta"
  DeleteRegKey HKCU "${UNKEY}"
  ; connection to Claude Desktop: without this file the extension reads nothing any more
  Delete "$PROFILE\.rosetta\verbindung.json"
  RMDir "$PROFILE\.rosetta"
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "$(T_WIPE)" /SD IDNO IDYES wipe IDNO keep
  wipe:
  RMDir /r "$DOCUMENTS\Rosetta"
  ; only our own subfolder; the parent goes only if it is empty then
  RMDir /r "$PROFILE\Rosetta\daten"
  RMDir "$PROFILE\Rosetta"
  RMDir /r "$APPDATA\Rosetta"
  keep:
SectionEnd
