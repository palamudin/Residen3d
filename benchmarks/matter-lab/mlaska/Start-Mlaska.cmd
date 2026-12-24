@echo off
cd /d "%~dp0"
where node.exe >nul 2>nul && goto serve
if exist "Camp-Mlaska-12.1.html" goto open
where python.exe >nul 2>nul || (echo This checkout needs Node.js or Python 3.10+ to launch. & pause & exit /b 1)
python build.py || (pause & exit /b 1)
:open
start "" "Camp-Mlaska-12.1.html"
exit /b
:serve
node serve.cjs
pause
