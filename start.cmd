@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22.12 or later.
  pause
  exit /b 1
)
set PORT=0
node serve.mjs --open
pause
