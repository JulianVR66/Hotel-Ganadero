@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo Creando acceso directo "Hotel Ganadero" en el Escritorio...

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$desktop = [Environment]::GetFolderPath('Desktop');" ^
  "$shortcutPath = Join-Path $desktop 'Hotel Ganadero.lnk';" ^
  "$shell = New-Object -ComObject WScript.Shell;" ^
  "$sc = $shell.CreateShortcut($shortcutPath);" ^
  "$sc.TargetPath = Join-Path '%~dp0' 'Abrir_Hotel_Ganadero.bat';" ^
  "$sc.WorkingDirectory = '%~dp0';" ^
  "$sc.Description = 'Abrir Hotel Ganadero (Local sin internet)';" ^
  "$sc.WindowStyle = 7;" ^
  "$sc.IconLocation = 'shell32.dll,44';" ^
  "$sc.Save();" ^
  "Write-Host 'Acceso directo creado en:' $shortcutPath"

echo.
echo Listo. Ya puedes abrir Hotel Ganadero desde el icono en tu Escritorio.
pause
