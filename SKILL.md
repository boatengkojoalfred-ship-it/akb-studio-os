# AKB Studio OS — Build Rules

- Stack: Electron + React + Vite + TypeScript.
- NEVER edit these protected files:
  - `electron/downloader.ts`
  - `electron/chrome-session-sync.ts`
  - `electron/adblocker.ts`
  - `electron/views-manager.ts`
  - `src/components/LockScreen.tsx`
- Verify every change with: `npx tsc --noEmit && npm run build`
- Install/update the Mac app with `./Build-AKB-Studio.command`.
- Do NOT build a Windows `.exe` and do NOT upload anything to GitHub.
