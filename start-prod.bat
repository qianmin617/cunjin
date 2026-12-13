@echo off
chcp 65001 >nul
title Cunjin - Task and Schedule Workbench
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. Install Node 20+ first: https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/4] Installing dependencies, first run only...
  call npm install --no-audit --no-fund || goto :err
)

if not exist ".build\BUILD_ID" (
  echo [2/4] Building production bundle, about 1 minute...
  call npm run build:safe || goto :err
)

echo [3/4] Backing up database...
call node scripts\backup-db.mjs

echo [4/4] Starting server: http://localhost:3000
start "Cunjin Server" /min npm start -- -p 3000
ping -n 7 127.0.0.1 >nul
start "" http://localhost:3000
echo.
echo Server is running in the minimized window "Cunjin Server".
echo Close that window to stop the app.
timeout /t 8 >nul
exit /b 0

:err
echo.
echo [ERROR] A step failed. See messages above.
pause
exit /b 1
