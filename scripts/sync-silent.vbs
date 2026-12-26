Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
projectDir = fso.GetParentFolderName(scriptDir)
cmd = "cmd /c cd /d """ & projectDir & """ && node scripts\sync.mjs > sync.log 2>&1"
shell.Run cmd, 0, False
