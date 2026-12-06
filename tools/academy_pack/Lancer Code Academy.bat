@echo off
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0lancer.ps1"
if errorlevel 1 pause
