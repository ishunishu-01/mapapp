@echo off
title TravelMap Backend + Frontend Launcher
cd /d "%~dp0"

echo ==============================================================
echo   STARTING SEPARATED TRAVELMAP (LARAVEL API + REACT VITE)
echo ==============================================================
echo.
echo  Backend (Laravel API) : http://127.0.0.1:8000
echo  Frontend (React UI)   : http://localhost:5173
echo  Admin Login           : http://localhost:5173/admin/login
echo.

:: Start Backend in its own terminal window
start "TravelMap Backend (Laravel :8000)" cmd /k "cd /d "%~dp0backend" && C:\xampp\php\php.exe artisan serve --host=127.0.0.1 --port=8000"

:: Start Frontend in its own terminal window
start "TravelMap Frontend (React :5173)" cmd /k "cd /d "%~dp0frontend" && npm run dev"

:: Open React Public Website after 3 seconds
start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:5173"
