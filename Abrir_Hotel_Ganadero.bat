@echo off
chcp 65001 >nul
title Hotel Ganadero - Aplicacion Local
cd /d "%~dp0"

echo ==================================================
echo   HOTEL GANADERO - INICIADOR LOCAL PARA WINDOWS
echo ==================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [!] No se encontro Node.js instalado en este PC.
  echo.
  echo Para ejecutar Hotel Ganadero sin internet necesitas instalar
  echo Node.js ^(version LTS recomendada^) una sola vez.
  echo Se abrira la pagina oficial de descarga...
  start "" "https://nodejs.org/"
  echo.
  echo Despues de instalar Node.js, vuelve a hacer doble clic aqui.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/3] Primera ejecucion: instalando dependencias locales...
  echo Esto puede tardar entre 30 segundos y 2 minutos.
  echo.
  call npm install
  if errorlevel 1 (
    echo.
    echo [ERROR] No se pudieron instalar las dependencias.
    echo Verifica tu conexion a internet solo para esta primera instalacion.
    pause
    exit /b 1
  )
  echo.
)

if not exist "dist\index.html" (
  echo [2/3] Preparando aplicacion para inicio rapido...
  call npm run build
  if errorlevel 1 (
    echo.
    echo [ERROR] Fallo la compilacion inicial de la aplicacion.
    pause
    exit /b 1
  )
  echo.
)

powershell -NoProfile -Command "try { $c = New-Object System.Net.Sockets.TcpClient('127.0.0.1', 3000); $c.Close(); exit 0 } catch { exit 1 }"
if %errorlevel%==0 (
  echo [OK] El servidor ya estaba activo. Abriendo ventana...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$url='http://localhost:3000'; $candidates=@(\"$env:ProgramFiles\Google\Chrome\Application\chrome.exe\",\"${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe\",\"$env:LocalAppData\Google\Chrome\Application\chrome.exe\",\"${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe\",\"$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe\"); $exe=$candidates | Where-Object { Test-Path $_ } | Select-Object -First 1; if ($exe) { Start-Process $exe \"--app=$url\" } else { Start-Process $url }"
  exit /b 0
)

echo [3/3] Iniciando servidor local en http://localhost:3000 ...
echo Tus datos se guardan en: %~dp0datos_ganaderia
echo Tus respaldos se guardan en: %~dp0respaldos_ganaderia
echo.
echo IMPORTANTE: No cierres esta ventana negra mientras uses la aplicacion.
echo Cuando termines de trabajar, puedes cerrarla normalmente.
echo.

start "" /b powershell -NoProfile -ExecutionPolicy Bypass -Command "$url='http://localhost:3000'; for($i=0;$i -lt 40;$i++){ try{ $c=New-Object System.Net.Sockets.TcpClient('127.0.0.1',3000); $c.Close(); break } catch { Start-Sleep -Milliseconds 500 } }; $candidates=@(\"$env:ProgramFiles\Google\Chrome\Application\chrome.exe\",\"${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe\",\"$env:LocalAppData\Google\Chrome\Application\chrome.exe\",\"${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe\",\"$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe\"); $exe=$candidates | Where-Object { Test-Path $_ } | Select-Object -First 1; if ($exe) { Start-Process $exe \"--app=$url\" } else { Start-Process $url }"

set "NODE_ENV=production"
call npx tsx server.ts
if errorlevel 1 (
  echo.
  echo [ERROR] El servidor local se detuvo inesperadamente.
  pause
)
