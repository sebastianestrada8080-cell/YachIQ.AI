@echo off
title Yachiq AI - Servidor LAN
cd /d "%~dp0"

echo.
echo Preparando servidor...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\free-port.ps1"
if errorlevel 1 (
  echo.
  echo No se pudo liberar el puerto. Revisa el mensaje anterior.
  pause
  exit /b 1
)

echo.
echo Iniciando Yachiq AI...
echo.
python server.py

if errorlevel 1 (
  echo.
  echo No se pudo iniciar el servidor.
  pause
)
