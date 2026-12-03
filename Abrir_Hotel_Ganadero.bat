@echo off
setlocal
title Hotel Ganadero - Aplicacion Local
cd /d "%~dp0"

echo ==================================================
echo   HOTEL GANADERO - INICIADOR LOCAL PARA WINDOWS
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 goto :no_node

if not exist "node_modules\.bin\esbuild.cmd" goto :instalar_deps
if not exist "node_modules\express\package.json" goto :instalar_deps
goto :verificar_build

:instalar_deps
echo [1/3] Primera ejecucion: instalando dependencias locales...
echo Esto puede tardar entre 30 segundos y 2 minutos.
echo.
call npm install --include=dev --no-audit --no-fund
if errorlevel 1 goto :reintentar_install
goto :verificar_build

:reintentar_install
echo.
echo Reintentando instalacion en modo compatible...
call npm install --include=dev --legacy-peer-deps --no-audit --no-fund
if errorlevel 1 goto :error_install

:verificar_build
if not exist "dist\index.html" goto :compilar_app
if not exist "dist\server.mjs" goto :compilar_server
goto :verificar_activo

:compilar_app
echo.
echo [2/3] Compilando interfaz de usuario...
call npm run build
if errorlevel 1 goto :error_build

:compilar_server
echo.
echo [2/3] Preparando servidor local...
call "%~dp0node_modules\.bin\esbuild.cmd" server.ts --bundle --platform=node --format=esm --packages=external --outfile=dist\server.mjs
if errorlevel 1 goto :error_build

:verificar_activo
if not exist "%~dp0scripts_windows\abrir_app.ps1" goto :arrancar_nuevo
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts_windows\abrir_app.ps1" -BaseDir "%~dp0." -CheckOnly
if not errorlevel 1 goto :ya_activo

:arrancar_nuevo
if exist "datos_ganaderia\.server_url" del /f /q "datos_ganaderia\.server_url" >nul 2>nul

echo.
echo [3/3] Iniciando servidor local en tu PC...
echo Carpeta de datos: %~dp0datos_ganaderia
echo Carpeta de respaldos: %~dp0respaldos_ganaderia
echo.
echo IMPORTANTE: Deja esta ventana abierta mientras uses el programa.
echo Cuando termines de trabajar, puedes cerrarla normalmente.
echo.

if exist "%~dp0scripts_windows\abrir_app.ps1" start "" /b powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts_windows\abrir_app.ps1" -BaseDir "%~dp0."

set "NODE_ENV=production"
set "LOCAL_HOST_ONLY=true"
set "ALLOW_PORT_FALLBACK=true"
node "%~dp0dist\server.mjs"
if errorlevel 1 goto :error_server
goto :fin

:ya_activo
echo [OK] Hotel Ganadero ya estaba activo. Se abrio la ventana.
goto :fin

:no_node
echo [!] No se encontro Node.js instalado en este PC.
echo.
echo Para ejecutar Hotel Ganadero en tu computador necesitas instalar
echo Node.js ^(version LTS recomendada^) una sola vez desde:
echo   https://nodejs.org/
echo.
start "" "https://nodejs.org/"
pause
exit /b 1

:error_install
echo.
echo [ERROR] No se pudieron instalar las dependencias con npm.
echo Asegurate de tener conexion a internet solo en esta primera instalacion
echo y que la carpeta tenga permisos de escritura ^(por ejemplo C:\HotelGanadero^).
pause
exit /b 1

:error_build
echo.
echo [ERROR] No se pudo compilar la aplicacion localmente.
pause
exit /b 1

:error_server
echo.
echo [ERROR] El servidor local no pudo iniciar o se detuvo con un error.
echo Revisa el mensaje de arriba para ver el detalle.
pause
exit /b 1

:fin
endlocal
