@echo off
title TravelMap Sri Lanka (Laravel + React + MySQL)
cd /d "%~dp0"

echo ============================================================
echo        TRAVELMAP SRI LANKA (LARAVEL + REACT + MYSQL)
echo ============================================================
echo.
echo  Public Website : http://127.0.0.1:8000
echo  Admin Login    : http://127.0.0.1:8000/admin/login
echo.
echo (Keep this window open while using the website)
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:8000"

if exist "C:\xampp\php\php.exe" (
    "C:\xampp\php\php.exe" artisan serve --host=127.0.0.1 --port=8000
    goto :end
)

php artisan serve --host=127.0.0.1 --port=8000

:end
if %errorlevel% neq 0 (
    echo.
    echo Server stopped or port 8000 is busy.
    pause
)
