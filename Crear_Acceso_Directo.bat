@echo off
setlocal
title Hotel Ganadero - Crear Acceso Directo
cd /d "%~dp0"

echo Creando acceso directo "Hotel Ganadero" en el Escritorio...
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts_windows\crear_acceso.ps1" -BaseDir "%~dp0."
if errorlevel 1 goto :error_acceso

echo.
echo Listo. Ya puedes abrir Hotel Ganadero desde tu Escritorio.
pause
exit /b 0

:error_acceso
echo.
echo [!] No se pudo crear automaticamente con PowerShell.
echo Haz clic derecho sobre Abrir_Hotel_Ganadero.bat ^> Enviar a ^> Escritorio ^(crear acceso directo^).
pause
exit /b 1
