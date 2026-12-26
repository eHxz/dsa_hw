@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22.12 or later.
  pause
  exit /b 1
)
set PORT=4173
start "" http://127.0.0.1:4173
node serve.mjs
pause
