' µServices.dev Daemon — Iniciador silencioso (sin ventana CMD)
' Lanza node en segundo plano; cerrar este script no afecta al proceso.
Dim WshShell, daemonPath
Set WshShell = CreateObject("WScript.Shell")
daemonPath = WshShell.ExpandEnvironmentStrings("%USERPROFILE%") & "\.mservices\daemon\dist\index.js"
WshShell.Run "node """ & daemonPath & """", 0, False
Set WshShell = Nothing
