@echo off
title Code Academy - installation
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
if errorlevel 1 (
  echo.
  echo  ERREUR : voir le message ci-dessus.
)
echo.
pause
