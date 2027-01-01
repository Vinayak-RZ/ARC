; Installing over an older Arc must not leave its files behind: the uninstaller would miss them, and
; the new server could load old Python modules. So the two folders the installer owns are emptied
; first, and only where an Arc server is already there, never in a folder of the student's own.
; Saved work is elsewhere (%LOCALAPPDATA%\dev.arc.desktop) and is not touched.
!macro NSIS_HOOK_PREINSTALL
  ${If} ${FileExists} "$INSTDIR\server\arc-server.exe"
    ; Tauri's own "is it running?" check comes after this hook, and does not know the server.
    !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    !insertmacro CheckIfAppIsRunning "$INSTDIR\server\arc-server.exe" "${PRODUCTNAME}"
    RMDir /r "$INSTDIR\server"
    RMDir /r "$INSTDIR\ngspice"
  ${EndIf}
!macroend
