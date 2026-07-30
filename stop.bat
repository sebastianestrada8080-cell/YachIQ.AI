@echo off
title Yachiq AI - Detener servidor
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\free-port.ps1"
if errorlevel 1 (
  pause
  exit /b 1
)

echo Servidor detenido correctamente.
pause
