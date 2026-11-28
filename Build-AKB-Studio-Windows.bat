@echo off
REM ==============================================================================
REM  AKB STUDIO OS - ONE-COMMAND PRODUCTION WINDOWS (x64) BUILD SCRIPT
REM  Target: Windows (x64) NSIS Installer & Portable Executable
REM  Output: release-win/
REM ==============================================================================

echo.
echo ======================================================================
echo          🚀 AKB STUDIO OS - Windows (x64) BUILD SCRIPT
echo ======================================================================
echo.

echo 📦 [1/3] Compiling React frontend and Electron TypeScript...
call npm run build

echo.
echo 🔨 [2/3] Packaging Windows x64 NSIS Installer and Portable EXE...
call npx electron-builder --win --x64 --config.directories.output=release-win

echo.
echo ======================================================================
echo   ✅ BUILD COMPLETE! Check release-win/ for the Windows .exe binaries.
echo ======================================================================
echo.
pause
