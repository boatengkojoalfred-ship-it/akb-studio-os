# AKB Studio OS 2.0

> **All-in-One Studio Desktop OS & Multi-Profile Chromium Browser for Creatives & Entrepreneurs**  
> Custom-crafted for Alfred Boateng on macOS Intel (`x64`, 2019 13-inch MacBook Pro with Touch Bar).

---

## 🌟 Key Features

### 1. Chrome-Style Multi-Profile Engine (`persist:profile-<id>`)
- **Independent Sessions:** Every profile operates inside its own isolated partition (`persist:profile-<id>`), permanently stored in `~/Library/Application Support/AKB Studio/Partitions/`.
- **Zero Logouts:** WhatsApp Web, Instagram, TikTok, Gmail, Canva, and Meta Business Suite stay permanently signed in across builds, updates, and app restarts.
- **Pre-Seeded Profiles:**
  - `Boatengkojoalfred` — `boatengkojoalfred@gmail.com`
  - `Faithavenuehospitalandpluslab` — `faithavenuehospital@gmail.com`
  - `alfred` — `alfred@akbstudio.com`
  - `citakay imports` — `citakayimports@gmail.com`
  - `Kojoboatengveo` — `kojoboatengveo@gmail.com`
  - `DrDianaOwusuAfriyie` — `drdianaowusuafriyie@gmail.com`
  - `+ Add Profile` button for creating custom brand profiles on the fly.
- **Custom Portrait Uploader:** Upload your photo/headshot (PNG/JPG/WEBP) saved permanently in `~/Library/Application Support/AKB Studio/avatars/` for the Home Dashboard Hero Card, Touch ID Lock Screen, and individual Google Profiles.

### 2. Studio Home Dashboard (`plus.im` / `shape.ag` aesthetic)
- **1-Click Theme Switcher:** Instant toggle between **Daylight Studio** (crisp, modern light) and **Emerald Dark** (deep emerald-slate aesthetic).
- **Hero Card:** Custom portrait photo, live Accra, Ghana (GMT/UTC) time & date ticker, and studio greeting.
- **Universal Quick Omnibox:** Search Google, launch apps, or navigate to URLs.
- **Persistent Scratchpad & Prompt Vault:** Auto-saved markdown notepad for shoot notes, shotlists, client emails, and 1-click copyable video prompt templates.
- **Categorized 1-Click Tiles:** Creative Studio, Social Media Hub, Workspace, and Open-Source Tools.

### 3. All-In-One Left App Rail & Offline PDF Suite
- **Per-Profile Pinned Apps:** Gmail, WhatsApp Web, Instagram, Meta Business Suite, TikTok, Telegram, Snapchat, Canva, Pinterest, Google Flow, xTool Creative Space.
- **Built-in Offline PDF Suite:** 100% private, client-side PDF engine powered by `pdf-lib`:
  - **Merge PDFs:** Combine multiple PDF documents into one.
  - **Split PDFs:** Extract page ranges (e.g. `1-3, 5`).
  - **Images to PDF:** Convert multi-image collections into high-resolution PDFs.
  - Zero cloud dependencies or file size restrictions.

### 4. Open-Source Tools Hub & Local Dictation
- Configurable endpoints for:
  - **Postiz** (`http://localhost:3000`) — Autonomous Social Scheduler.
  - **OpenWhispr** (`http://localhost:8000`) — Local Voice Dictation.
  - **AppFlowy** (`http://localhost:8080`) — Docs, wikis, and project management.
  - **NocoDB** (`http://localhost:8082`) — Client & shoot database.
  - **VoiceStudio** (`http://localhost:7860`) — Voice synthesis & AI audio.
  - **Open-Generative-AI** (`http://localhost:5000`) — Local LLM and diffusion gateway.
  - **SeedVR2** (`http://localhost:7865`) — 4K video and photo upscaler.
- **Built-in Voice Dictation Scratchpad:** Live audio wave visualizer and speech-to-text dictation with instant 1-click append to your daily scratchpad.

### 5. Full Chromium Browser & Universal Video Downloader
- Chromium `WebContentsView` multi-tab browser with Back, Forward, Reload, omnibox, and **Split-Screen Mode** (view 2 tabs or profiles side-by-side).
- **In-Omnibox Video Downloader:** Detects YouTube, TikTok, Instagram Reels, Facebook, Pinterest, Twitter/X, and Snapchat URLs and uses bundled `yt-dlp` + `ffmpeg` to download **Best MP4 (up to 4K/1080p)** or **MP3 Audio** with live progress bars and **Reveal in Finder**.

### 6. Native macOS Touch ID & Fallback PIN Lock
- Native Touch ID prompt via `systemPreferences.promptTouchID("Unlock AKB Studio OS")`.
- 4-digit fallback PIN keypad (default `1234`, configurable in Settings).
- Global keyboard shortcut: `Cmd+L` to lock instantly.
- Automatic lock on macOS sleep and lock-screen events.

### 7. MacBook Pro Touch Bar Integration
- Native Touch Bar support for the 2019 13-inch MacBook Pro:
  - `⚡ Studio Home`
  - `◀` Back / `▶` Forward / `⟳` Reload
  - `⬇ Download Video`
  - `☀️/🌙 Theme Toggle`
  - `🔒 Lock Screen`

---

## 🛠️ One-Command Build & Install

Run the included double-clickable script:

```bash
./Build-AKB-Studio.command
```

This compiles Vite, builds TypeScript, packages the application for Intel macOS (`x64`), and installs directly into `/Applications/AKB Studio.app` while safely preserving all your partitions, accounts, and avatars in `~/Library/Application Support/AKB Studio/`.
