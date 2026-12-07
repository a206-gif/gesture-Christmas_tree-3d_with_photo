@echo off
setlocal
cd /d "%~dp0"
echo.
echo ================================================
echo   PROJECT NOEL - Local Launcher
echo ================================================
echo.
where node >nul 2>nul
if %errorlevel%==0 (
  node server.mjs
  goto :end
)
where py >nul 2>nul
if %errorlevel%==0 (
  start "" "http://127.0.0.1:8765/index.html"
  py -m http.server 8765 --bind 127.0.0.1
  goto :end
)
where python >nul 2>nul
if %errorlevel%==0 (
  start "" "http://127.0.0.1:8765/index.html"
  python -m http.server 8765 --bind 127.0.0.1
  goto :end
)
echo ERROR: Node.js or Python 3 is required.
echo Install Node.js LTS from https://nodejs.org/ and double-click this file again.
pause
:end
