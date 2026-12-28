@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
if not exist node_modules\ws\package.json goto install
if not exist node_modules\qrcode\package.json goto install
goto run
:nonode
echo.
echo   I Knew That! needs Node.js, which isn't on this PC yet.
echo   Get the LTS version from https://nodejs.org, install it, then double-click this file again.
echo.
pause
exit /b
:install
echo Installing what the game needs, one moment...
call npm install
:run
rem (room for five sets of buzzers: see server.js)
set UV_THREADPOOL_SIZE=16
rem (one line, so that an update can replace this file while the game is running)
node server.js & pause & exit /b
