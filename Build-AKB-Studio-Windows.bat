@echo off
cd /d "%~dp0"
echo ======================================================================
echo          AKB STUDIO OS - WINDOWS x64 BUILD AND PACKAGE
echo ======================================================================
echo [1/4] Type-checking TypeScript...
call npx tsc --noEmit
if %errorlevel% neq 0 exit /b %errorlevel%

echo [2/4] Building Vite renderer and Electron main/preload...
call npm run build
if %errorlevel% neq 0 exit /b %errorlevel%

echo [3/4] Packaging Windows x64 NSIS Installer and Portable EXE...
if exist "build\icon.ico" (
  call npx electron-builder --win --x64 --config.directories.output=release-win
) else (
  call npx electron-builder --win --x64 --config.directories.output=release-win --config.win.icon=null
)
if %errorlevel% neq 0 exit /b %errorlevel%

echo.
echo SUCCESS! Windows builds are in: %~dp0release-win
pause
