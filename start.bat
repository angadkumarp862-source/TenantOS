@echo off
setlocal
title TenantOS Launcher

set "ROOT_DIR=%~dp0"
set "BACKEND_DIR=%ROOT_DIR%backend"
set "FRONTEND_DIR=%ROOT_DIR%frontend"

rem Redirect temp and npm cache to D drive when C drive is low on space
if exist "D:\" (
    if not exist "D:\tmp\npm-cache" mkdir "D:\tmp\npm-cache" >nul 2>nul
    set "TEMP=D:\tmp"
    set "TMP=D:\tmp"
    set "npm_config_cache=D:\tmp\npm-cache"
)

echo ============================================
echo   Starting TenantOS Multi-Tenant SaaS
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    pause
    exit /b 1
)

if not exist "%BACKEND_DIR%\package.json" (
    echo [ERROR] Backend folder not found at: %BACKEND_DIR%
    pause
    exit /b 1
)

if not exist "%FRONTEND_DIR%\package.json" (
    echo [ERROR] Frontend folder not found at: %FRONTEND_DIR%
    pause
    exit /b 1
)

if not exist "%BACKEND_DIR%\node_modules" (
    echo [INFO] Installing backend dependencies...
    pushd "%BACKEND_DIR%"
    call npm install
    if errorlevel 1 (
        echo [ERROR] Backend npm install failed.
        popd
        pause
        exit /b 1
    )
    popd
)

if not exist "%FRONTEND_DIR%\node_modules" (
    echo [INFO] Installing frontend dependencies...
    pushd "%FRONTEND_DIR%"
    call npm install
    if errorlevel 1 (
        echo [ERROR] Frontend npm install failed.
        popd
        pause
        exit /b 1
    )
    popd
)

echo [1/2] Starting Backend server on http://localhost:5000 ...
start "TenantOS Backend" /D "%BACKEND_DIR%" cmd /k "npm run dev"

echo [2/2] Starting Frontend dev server on http://localhost:5173 ...
start "TenantOS Frontend" /D "%FRONTEND_DIR%" cmd /k "npm run dev"

timeout /t 3 /nobreak >nul
start "" "http://localhost:5173"

echo.
echo Both servers have been launched in separate windows!
echo.
echo   Backend API : http://localhost:5000/api/health
echo   Frontend    : http://localhost:5173
echo   Tenant ABC  : http://abc.127.0.0.1.nip.io:5173
echo   Tenant XYZ  : http://xyz.127.0.0.1.nip.io:5173
echo.
echo Close the two server windows whenever you want to stop them.
echo.
pause
