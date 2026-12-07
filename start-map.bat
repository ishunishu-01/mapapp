@echo off
title Live Map Tracker & Travel Server
cd /d "%~dp0"

echo ====================================================
echo       LIVE MAP TRACKER + TRAVEL SERVER (PHP)
echo ====================================================
echo.
echo Server starting on http://localhost:3000 ...
echo (Keep this black command window open while using the map)
echo.

:: Open browser after 2 seconds to make sure server is ready
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"

:: Prefer XAMPP PHP built-in server so api.php + MySQL/SQLite work automatically
if exist "C:\xampp\php\php.exe" (
    "C:\xampp\php\php.exe" -S 0.0.0.0:3000
    goto :end
)

where php >nul 2>nul
if %errorlevel%==0 (
    php -S 0.0.0.0:3000
    goto :end
)

:: Fallback to Python HTTP Server
python -m http.server 3000

:end
if %errorlevel% neq 0 (
    echo.
    echo Server stopped or port 3000 is busy.
    pause
)
