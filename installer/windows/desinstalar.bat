@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%LOCALAPPDATA%\Plaquinhas\desinstalar.ps1"
pause
