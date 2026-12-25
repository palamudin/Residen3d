@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo This server needs Node.js 22 or newer. Install Node.js and run again.
  pause
  exit /b 1
)
echo Add ?race to the address printed below for hosted racing. Press Ctrl+C to stop.
node server.cjs
if errorlevel 1 pause
