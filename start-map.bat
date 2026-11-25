@echo off
title Live Map Tracker
cd /d "%~dp0"

echo ====================================================
echo             LIVE MAP TRACKER SERVER
echo ====================================================
echo.
echo Server starting on http://localhost:3000 ...
echo (Keep this black command window open while using the map)
echo.

:: Open browser after 2 seconds to make sure server is ready
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"

:: Start Python HTTP Server
python -m http.server 3000
if %errorlevel% neq 0 (
    echo.
    echo Server stopped or port 3000 is busy.
    pause
)
