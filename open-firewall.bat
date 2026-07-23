@echo off
title Yachiq AI - Abrir puerto LAN (Admin)
cd /d "%~dp0"

net session >nul 2>&1
if errorlevel 1 (
  echo Este script requiere permisos de administrador.
  echo Haz clic derecho y selecciona "Ejecutar como administrador".
  pause
  exit /b 1
)

set PORT=5500
if exist config.env (
  for /f "tokens=1,2 delims==" %%A in ('findstr /R "^PORT=" config.env') do set PORT=%%B
)

echo Abriendo puerto TCP %PORT% en el firewall de Windows...
netsh advfirewall firewall delete rule name="Yachiq AI LAN" >nul 2>&1
netsh advfirewall firewall add rule name="Yachiq AI LAN" dir=in action=allow protocol=TCP localport=%PORT%

if errorlevel 1 (
  echo No se pudo crear la regla de firewall.
  pause
  exit /b 1
)

echo Regla creada correctamente.
echo Ahora ejecuta start.bat para iniciar el servidor.
pause
