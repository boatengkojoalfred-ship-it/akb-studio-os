#!/bin/bash
# ==============================================================================
#  AKB STUDIO OS — ONE-COMMAND PRODUCTION MAC BUILD & INSTALL SCRIPT
#  Target: Intel macOS (x64) for 2019 13-inch MacBook Pro with Touch Bar
#  Installs into: /Applications/AKB Studio.app
#  Preserves: ~/Library/Application Support/AKB Studio/ (sessions, avatars, settings)
# ==============================================================================

set -e

# Change directory to project root
cd "$(dirname "$0")"

# Configure PATH for Node, Python, and local binaries
export PATH="/Users/alfredboateng/.gemini/antigravity/bin:/Users/alfredboateng/.local/bin:/Library/Frameworks/Python.framework/Versions/3.12/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"

echo ""
echo "======================================================================"
echo "         🚀 AKB STUDIO OS — macOS Intel (x64) BUILD & INSTALL         "
echo "======================================================================"
echo "  Architecture:  Intel macOS (x64)"
echo "  Target App:    /Applications/AKB Studio.app"
echo "  Sessions:      Permanent (persist:profile-<id> in userData)"
echo "  Avatars:       Permanent (userData/avatars/)"
echo "======================================================================"
echo ""

# 1. Compile Vite frontend and Electron TypeScript main process
echo "📦 [1/4] Compiling React frontend & Electron TypeScript..."
npm run build

# 2. Package Intel macOS standalone application
echo ""
echo "🔨 [2/4] Packaging with electron-builder for Intel macOS (x64)..."
npx electron-builder --mac --x64 --dir

# 3. Safely install into /Applications/
echo ""
echo "📲 [3/4] Installing into /Applications/AKB Studio.app..."

# Gracefully terminate existing running instance if open
pkill -f "AKB Studio" 2>/dev/null || true
sleep 1

# Remove existing app bundle in /Applications (never touches ~/Library/Application Support)
if [ -d "/Applications/AKB Studio.app" ]; then
  echo "  -> Removing previous app version from /Applications/AKB Studio.app..."
  rm -rf "/Applications/AKB Studio.app"
fi

# Copy newly built .app into /Applications
echo "  -> Deploying new AKB Studio.app bundle to /Applications/..."
cp -R "dist-app/mac/AKB Studio.app" "/Applications/"

# Clear macOS quarantine attributes to allow immediate launch without security blocks
echo "  -> Clearing Gatekeeper quarantine attributes..."
xattr -cr "/Applications/AKB Studio.app" 2>/dev/null || true

# 4. Success confirmation
echo ""
echo "======================================================================"
echo "  ✅ SUCCESS! AKB STUDIO OS IS READY TO LAUNCH!                       "
echo "======================================================================"
echo "  App Location:       /Applications/AKB Studio.app"
echo "  Partition Storage:  ~/Library/Application Support/AKB Studio/Partitions/"
echo "  Custom Headshots:   ~/Library/Application Support/AKB Studio/avatars/"
echo "  Video Downloads:    ~/Downloads/AKB Studio Downloads/"
echo ""
echo "  You can now open 'AKB Studio' directly from Spotlight, Launchpad,"
echo "  or by double-clicking /Applications/AKB Studio.app!"
echo "======================================================================"
echo ""
