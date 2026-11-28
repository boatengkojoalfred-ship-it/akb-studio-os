import {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  systemPreferences,
  globalShortcut,
  powerMonitor,
  protocol,
  net,
  session,
  shell,
} from 'electron';
import * as path from 'path';
import * as url from 'url';
import * as fs from 'fs';
import { Readable } from 'stream';
import { spawn } from 'child_process';
import { AppStore } from './store';
import { ProfileManager, getModernUserAgent } from './profile-manager';
import { ViewsManager } from './views-manager';
import { VideoDownloader } from './downloader';
import { globalAdBlocker } from './adblocker';
import { globalBrowserImporter } from './browser-importer';
import { globalChromeSessionSync } from './chrome-session-sync';
import { createStudioTouchBar } from './touchbar';
import { AppSettings, ViewBounds, SocialPlatformId, SocialAccount, Bookmark } from './types';

// Optimize hardware, codec playback, and remove AutomationControlled flag so Google Sign-In accepts login
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling');
app.commandLine.appendSwitch('enable-features', 'WebAuthenticationCableV2');
app.commandLine.appendSwitch('disable-blink-features', 'AutomationControlled');

// Set global modern User-Agent fallback matching process.versions.chrome
app.userAgentFallback = getModernUserAgent();

// Register custom protocols for local avatars and local video/audio streaming
protocol.registerSchemesAsPrivileged([
  { scheme: 'akb-avatar', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'akb-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true } },
]);

let mainWindow: BrowserWindow | null = null;
let store: AppStore;
let profileManager: ProfileManager;
let viewsManager: ViewsManager;
let videoDownloader: VideoDownloader;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1024,
    minHeight: 700,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 16 },
    backgroundColor: '#061311',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  store = new AppStore();
  profileManager = new ProfileManager(store);
  viewsManager = new ViewsManager(mainWindow, profileManager, store);
  videoDownloader = new VideoDownloader();
  (global as any).videoDownloader = videoDownloader;
  (global as any).viewsManager = viewsManager;

  // Real-time Ad & Tracker block notification to UI
  profileManager.setAdBlockListener((profileId, count) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('adblock-count-updated', { profileId, count });
    }
  });

  // Automatically import local Chrome bookmarks if available into profile
  try {
    globalBrowserImporter.autoImportLocalChromeIfPresent(store);
  } catch (err) {
    console.warn('autoImportLocalChrome notice:', err);
  }

  // Lazy initialization: do NOT eagerly boot all 11 social views simultaneously at startup.
  // Social accounts mount smoothly on first click in LeftRail, keeping the Intel MacBook Pro cool and silent.
  try {
    const socialAccounts = store.getSocialAccounts();
    viewsManager.initSocialAccounts(socialAccounts);
  } catch (err) {
    console.warn('initSocialAccounts notice:', err);
  }

  // Set up Touch Bar for 2019 MacBook Pro with Touch Bar
  try {
    const touchBar = createStudioTouchBar(mainWindow, {
      onHome: () => {
        viewsManager.showHomeDashboard();
        mainWindow?.webContents.send('active-tab-changed', null);
      },
      onBack: () => {
        const active = viewsManager.getActiveTab();
        if (active) viewsManager.goBack(active.id);
      },
      onForward: () => {
        const active = viewsManager.getActiveTab();
        if (active) viewsManager.goForward(active.id);
      },
      onReload: () => {
        const active = viewsManager.getActiveTab();
        if (active) viewsManager.reload(active.id);
      },
      onDownload: () => {
        const active = viewsManager.getActiveTab();
        if (active) {
          mainWindow?.webContents.send('trigger-download', { url: active.url });
        }
      },
      onToggleTheme: () => {
        mainWindow?.webContents.send('toggle-theme');
      },
      onLock: () => {
        viewsManager.setLocked(true);
        viewsManager.showHomeDashboard();
        mainWindow?.webContents.send('lock-app');
      },
    });
    mainWindow.setTouchBar(touchBar);
  } catch (err) {
    console.warn('TouchBar setup notice:', err);
  }

  // Load URL or dist/index.html
  const isDev = process.env.NODE_ENV === 'development' || (!app.isPackaged && !!process.env.VITE_DEV_SERVER_URL);
  const distPath = path.join(__dirname, '../dist/index.html');

  console.log(`[Main] Loading path: ${distPath} (packaged: ${app.isPackaged})`);

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(distPath).catch((err) => {
      console.error('[Main] Failed to load index.html from path:', distPath, err);
      mainWindow?.loadURL('http://localhost:5173').catch((fallbackErr) => {
        console.error('[Main] Dev server fallback also failed:', fallbackErr);
      });
    });
  }

  // Monitor renderer health and errors
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.error(`[Renderer Fail] Code ${errorCode}: ${errorDescription} (${validatedURL})`);
  });

  mainWindow.webContents.on('render-process-gone', (event, details) => {
    console.error('[Renderer Crash] Render process gone:', details);
  });

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    if (level >= 2) {
      console.error(`[Renderer Console Error] (${sourceId}:${line}) ${message}`);
    } else {
      console.log(`[Renderer Console] ${message}`);
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  registerShortcuts();
}

function registerShortcuts() {
  // Cmd+L to lock app
  globalShortcut.register('CommandOrControl+L', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      viewsManager.setLocked(true);
      viewsManager.showHomeDashboard();
      mainWindow.webContents.send('lock-app');
    }
  });
}

// Power monitor auto-lock on sleep/lock-screen
powerMonitor.on('lock-screen', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    viewsManager.setLocked(true);
    viewsManager.showHomeDashboard();
    mainWindow.webContents.send('lock-app');
  }
});

powerMonitor.on('suspend', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    viewsManager.setLocked(true);
    viewsManager.showHomeDashboard();
    mainWindow.webContents.send('lock-app');
  }
});

// Setup IPC Handlers
function setupIpcHandlers() {
  // Profiles & Avatars
  ipcMain.handle('get-profiles', () => profileManager.getProfiles());
  ipcMain.handle('add-profile', (_, { name, email, color }) => profileManager.addProfile(name, email, color));
  ipcMain.handle('update-profile', (_, { id, updates }) => profileManager.updateProfile(id, updates));
  ipcMain.handle('delete-profile', (_, id) => profileManager.deleteProfile(id));

  // Async fast saving for custom avatars
  ipcMain.handle('save-avatar', async (_, { targetId, base64Data, mimeType }) =>
    await profileManager.saveAvatar(targetId, base64Data, mimeType)
  );

  // Fast, non-blocking native file picker for avatars
  ipcMain.handle('pick-avatar-dialog', async (_, targetId: string = 'hero-portrait') => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Select Studio Portrait Photo',
        buttonLabel: 'Select Portrait',
        properties: ['openFile'],
        filters: [
          { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'avif'] },
        ],
      });

      if (result.canceled || result.filePaths.length === 0) {
        return null;
      }

      const selectedPath = result.filePaths[0];
      return await profileManager.saveAvatarFromFile(targetId, selectedPath);
    } catch (err) {
      console.warn('pick-avatar-dialog error:', err);
      return null;
    }
  });

  ipcMain.handle('get-hero-portrait', () => profileManager.getHeroPortrait());

  // Settings
  ipcMain.handle('get-settings', () => store.getSettings());
  ipcMain.handle('save-settings', (_, settings: Partial<AppSettings>) => store.saveSettings(settings));

  // Social Multi-Accounts
  ipcMain.handle('get-social-accounts', () => store.getSocialAccounts());
  ipcMain.handle('add-social-account', (_, { platformId, name, customUrl }: { platformId: SocialPlatformId; name: string; customUrl?: string }) => {
    const created = store.addSocialAccount(platformId, name, customUrl);
    viewsManager.getOrCreateSocialView(created);
    return created;
  });
  ipcMain.handle('update-social-account', (_, { id, updates }: { id: string; updates: Partial<SocialAccount> }) =>
    store.updateSocialAccount(id, updates)
  );
  ipcMain.handle('delete-social-account', (_, id: string) => {
    viewsManager.deleteSocialView(id);
    return store.deleteSocialAccount(id);
  });
  ipcMain.handle('activate-social-account', (_, id: string) => viewsManager.activateSocialAccount(id));
  ipcMain.handle('set-drawer-open', (_, isOpen: boolean) => viewsManager.setDrawerOpen(isOpen));
  ipcMain.handle('set-shield-open', (_, isOpen: boolean) => viewsManager.setShieldPopoverOpen(isOpen));
  ipcMain.handle('set-bookmarks-visible', (_, visible: boolean) => viewsManager.setBookmarksBarVisible(visible));

  // Tabs & Views
  ipcMain.handle('create-tab', (_, { profileId, url }) => {
    const tab = viewsManager.createTab(profileId, url);
    viewsManager.activateTab(tab.id);
    return {
      id: tab.id,
      profileId: tab.profileId,
      url: tab.url,
      title: tab.title,
      favicon: tab.favicon,
      canGoBack: tab.canGoBack,
      canGoForward: tab.canGoForward,
      isLoading: tab.isLoading,
    };
  });

  ipcMain.handle('activate-tab', (_, tabId: string) => viewsManager.activateTab(tabId));
  ipcMain.handle('close-tab', (_, tabId: string) => viewsManager.closeTab(tabId));
  ipcMain.handle('navigate-tab', (_, { tabId, url }) => viewsManager.navigateTab(tabId, url));
  ipcMain.handle('go-back', (_, tabId: string) => viewsManager.goBack(tabId));
  ipcMain.handle('go-forward', (_, tabId: string) => viewsManager.goForward(tabId));
  ipcMain.handle('reload-tab', (_, tabId: string) => viewsManager.reload(tabId));
  ipcMain.handle('show-home-dashboard', () => viewsManager.showHomeDashboard());
  ipcMain.handle('detach-views', () => viewsManager.detachAllViews());
  ipcMain.handle('set-overlay-active', (_, active: boolean) => viewsManager.setOverlayActive(active));
  ipcMain.handle('set-split-screen', (_, { enabled, rightTabId }) =>
    viewsManager.setSplitScreen(enabled, rightTabId)
  );
  ipcMain.handle('update-view-bounds', (_, bounds: Partial<ViewBounds>) => viewsManager.setBounds(bounds));

  // Video Downloader
  ipcMain.handle('get-video-info', async (_, videoUrl: string) => {
    const activeProfileId = store.getSettings().activeProfileId || 'boatengkojoalfred';
    const sessions = [
      viewsManager.getSessionForUrlOrActive(videoUrl),
      profileManager.getSession(activeProfileId),
    ];
    return videoDownloader.getVideoInfo(videoUrl, sessions);
  });
  ipcMain.handle('start-download', async (_, { url, format, quality, customTitle }) => {
    const activeProfileId = store.getSettings().activeProfileId || 'boatengkojoalfred';
    const sessions = [
      viewsManager.getSessionForUrlOrActive(url),
      profileManager.getSession(activeProfileId),
    ];
    return videoDownloader.startDownload(
      url,
      format,
      quality,
      mainWindow,
      customTitle,
      sessions,
      () => viewsManager.getCapturedMedia(url)
    );
  });
  ipcMain.handle('show-in-folder', (_, filePath: string) => videoDownloader.showInFolder(filePath));
  ipcMain.handle('get-downloads-dir', () => videoDownloader.getDownloadsDir());

  // Touch ID & PIN Lock
  ipcMain.handle('can-prompt-touch-id', () => {
    if (process.platform !== 'darwin') return false;
    try {
      return systemPreferences.canPromptTouchID();
    } catch {
      return false;
    }
  });

  ipcMain.handle('prompt-touch-id', async (_, reason = 'Unlock AKB Studio OS') => {
    if (process.platform !== 'darwin') return true;
    try {
      if (systemPreferences.canPromptTouchID()) {
        await systemPreferences.promptTouchID(reason);
        return true;
      }
      return false;
    } catch (err) {
      console.warn('Touch ID prompt rejected or failed:', err);
      return false;
    }
  });

  ipcMain.handle('verify-pin', (_, pin: string) => {
    const settings = store.getSettings();
    const correctPin = settings.pinCode || '1234';
    return pin === correctPin;
  });

  ipcMain.handle('set-pin', (_, newPin: string) => {
    return store.saveSettings({ pinCode: newPin });
  });

  ipcMain.handle('set-locked', (_, locked: boolean) => viewsManager.setLocked(locked));
  ipcMain.handle('is-locked', () => viewsManager.getIsLocked());

  // Microphone permissions
  ipcMain.handle('check-mic-permission', async () => {
    if (process.platform !== 'darwin') return true;
    try {
      return systemPreferences.getMediaAccessStatus('microphone') === 'granted';
    } catch {
      return true;
    }
  });

  ipcMain.handle('ask-mic-permission', async () => {
    if (process.platform !== 'darwin') return true;
    try {
      return await systemPreferences.askForMediaAccess('microphone');
    } catch {
      return false;
    }
  });

  // System Chrome Launcher for Google / Gmail login
  ipcMain.handle('open-system-chrome', async (_, targetUrl?: string) => {
    const urlToOpen = targetUrl || 'https://accounts.google.com/ServiceLogin?continue=https://mail.google.com';
    try {
      if (process.platform === 'darwin') {
        const chromeApp = '/Applications/Google Chrome.app';
        if (fs.existsSync(chromeApp)) {
          spawn('open', ['-a', 'Google Chrome', urlToOpen]);
          return true;
        }
      } else if (process.platform === 'win32') {
        const localApp = process.env.LOCALAPPDATA || '';
        const progFiles = process.env.PROGRAMFILES || '';
        const progFilesX86 = process.env['ProgramFiles(x86)'] || '';
        const chromeCandidates = [
          path.join(progFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(progFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        ];
        for (const cand of chromeCandidates) {
          if (fs.existsSync(cand)) {
            spawn(cand, [urlToOpen], { detached: true });
            return true;
          }
        }
      }
      await shell.openExternal(urlToOpen);
      return true;
    } catch (err) {
      console.warn('open-system-chrome notice:', err);
      try {
        await shell.openExternal(urlToOpen);
        return true;
      } catch {
        return false;
      }
    }
  });

  // Chrome Google-Session Sync: Decrypt & Import Keychain/DPAPI Cookies directly into active session
  ipcMain.handle('detect-chrome-profiles', () => globalChromeSessionSync.detectChromeProfiles());

  ipcMain.handle(
    'sync-chrome-session',
    async (
      _,
      {
        profileId,
        chromeProfileFolder,
        targetUrl = 'https://mail.google.com',
      }: {
        profileId: string;
        chromeProfileFolder?: string;
        targetUrl?: string;
      }
    ) => {
      try {
        const targetProf = profileManager.getProfiles().find((p) => p.id === profileId) || {
          id: profileId,
          name: profileId,
        };
        const sess = profileManager.getSession(profileId);
        const result = await globalChromeSessionSync.syncCookiesToSession(sess, chromeProfileFolder, targetProf);

        if (result.success) {
          profileManager.updateProfile(profileId, { isSignedIn: true });

          // If the active tab belongs to this profile and is on Google sign-in / rejected page, reload to destination
          const activeTab = viewsManager.getActiveTab();
          if (activeTab && (activeTab.profileId === profileId || viewsManager.isCurrentGoogleAuthPage())) {
            viewsManager.navigateTab(activeTab.id, targetUrl);
          }
        }

        return result;
      } catch (err) {
        console.error('sync-chrome-session IPC error:', err);
        return {
          success: false,
          count: 0,
          message: (err as any)?.message || String(err),
        };
      }
    }
  );

  // Ad & Tracker Blocker
  ipcMain.handle('get-blocked-ads-count', (_, profileId: string) => globalAdBlocker.getBlockedCount(profileId));
  ipcMain.handle('is-adblocker-enabled', (_, profileId: string) => globalAdBlocker.isEnabled(profileId));
  ipcMain.handle('set-adblocker-enabled', (_, { profileId, enabled }: { profileId: string; enabled: boolean }) => {
    globalAdBlocker.setEnabled(profileId, enabled);
    return true;
  });

  // Bookmarks
  ipcMain.handle('get-bookmarks', (_, profileId: string) => store.getBookmarks(profileId));
  ipcMain.handle(
    'add-bookmark',
    (_, { profileId, bookmark }: { profileId: string; bookmark: { title: string; url: string; favicon?: string } }) =>
      store.addBookmark(profileId, bookmark)
  );
  ipcMain.handle(
    'remove-bookmark',
    (_, { profileId, idOrUrl }: { profileId: string; idOrUrl: string }) =>
      store.removeBookmark(profileId, idOrUrl)
  );
  ipcMain.handle(
    'update-bookmark',
    (_, { profileId, id, updates }: { profileId: string; id: string; updates: Partial<Bookmark> }) =>
      store.updateBookmark(profileId, id, updates)
  );

  // Browser Importer & Vault
  ipcMain.handle('detect-browser-profiles', () => globalBrowserImporter.detectBrowserProfiles());
  ipcMain.handle(
    'import-browser-bookmarks',
    (_, { bookmarksPath, profileId }: { bookmarksPath: string; profileId: string }) =>
      globalBrowserImporter.importBookmarksToProfile(bookmarksPath, profileId, store)
  );
  ipcMain.handle('import-bookmarks-dialog', async (_, profileId: string) => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Select Bookmarks File',
        buttonLabel: 'Import Bookmarks',
        properties: ['openFile'],
        filters: [{ name: 'Bookmarks', extensions: ['html', 'json', 'htm'] }],
      });
      if (result.canceled || result.filePaths.length === 0) return [];
      const selectedPath = result.filePaths[0];
      const content = fs.readFileSync(selectedPath, 'utf-8');
      const isHtml =
        selectedPath.endsWith('.html') ||
        selectedPath.endsWith('.htm') ||
        content.includes('<A HREF=') ||
        content.includes('<a href=');
      return globalBrowserImporter.importBookmarksToProfile(
        isHtml ? content : selectedPath,
        profileId,
        store,
        isHtml
      );
    } catch (e) {
      console.warn('import-bookmarks-dialog error:', e);
      return [];
    }
  });

  ipcMain.handle('import-passwords-dialog', async () => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Select Exported Passwords CSV',
        buttonLabel: 'Import Passwords',
        properties: ['openFile'],
        filters: [{ name: 'CSV Files', extensions: ['csv'] }],
      });
      if (result.canceled || result.filePaths.length === 0) return [];
      const selectedPath = result.filePaths[0];
      const content = fs.readFileSync(selectedPath, 'utf-8');
      const parsed = globalBrowserImporter.parsePasswordsCsv(content);
      const existing = globalBrowserImporter.getVaultCredentials();
      const merged = [...existing, ...parsed];
      globalBrowserImporter.saveVaultCredentials(merged);
      return merged;
    } catch (e) {
      console.warn('import-passwords-dialog error:', e);
      return [];
    }
  });

  ipcMain.handle('get-vault-credentials', () => globalBrowserImporter.getVaultCredentials());
  ipcMain.handle('delete-vault-credential', (_, id: string) =>
    globalBrowserImporter.deleteVaultCredential(id)
  );
}

app.whenReady().then(() => {
  // Request microphone permission on macOS startup
  if (process.platform === 'darwin' && systemPreferences.askForMediaAccess) {
    systemPreferences.askForMediaAccess('microphone').catch((err) => {
      console.warn('Microphone permission request notice:', err);
    });
  }

  // Pre-configure default session so camera/mic permissions and WebAuthn cable are approved
  try {
    const dummyStore = new AppStore();
    const pm = new ProfileManager(dummyStore);
    pm.configureSession(session.defaultSession);
  } catch (e) {
    console.warn('defaultSession configure notice:', e);
  }

  // Register custom streamable protocol for in-app media playback (MP4/MP3)
  try {
    protocol.handle('akb-media', async (request) => {
      try {
        const parsed = new URL(request.url);
        let rawPath = parsed.searchParams.get('path');
        if (!rawPath) {
          rawPath = parsed.pathname.replace(/^\/+/, '');
        }
        let targetPath = rawPath || '';

        // Safe decode only if encoded
        try {
          if (targetPath.includes('%')) {
            targetPath = decodeURIComponent(targetPath);
          }
        } catch {}

        // Normalize Windows drive paths: e.g. "/C:/Users/..." -> "C:\Users\..."
        if (process.platform === 'win32') {
          targetPath = targetPath.replace(/^\/+/, '');
          targetPath = path.win32.normalize(targetPath);
        } else {
          if (!targetPath.startsWith('/')) {
            targetPath = '/' + targetPath;
          }
          targetPath = path.posix.normalize(targetPath);
        }

        if (!fs.existsSync(targetPath)) {
          return new Response('Media file not found: ' + targetPath, {
            status: 404,
            headers: { 'Access-Control-Allow-Origin': '*' },
          });
        }

        const stat = await fs.promises.stat(targetPath);
        const fileSize = stat.size;

        const ext = path.extname(targetPath).toLowerCase();
        let contentType = 'application/octet-stream';
        if (ext === '.mp4' || ext === '.m4v') {
          contentType = 'video/mp4';
        } else if (ext === '.mp3') {
          contentType = 'audio/mpeg';
        } else if (ext === '.webm') {
          contentType = 'video/webm';
        } else if (ext === '.ogg') {
          contentType = 'audio/ogg';
        } else if (ext === '.wav') {
          contentType = 'audio/wav';
        } else if (ext === '.m4a' || ext === '.aac') {
          contentType = 'audio/mp4';
        }

        const rangeHeader = request.headers.get('range');
        if (rangeHeader) {
          const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
          if (match) {
            const start = parseInt(match[1], 10);
            const end = match[2] ? parseInt(match[2], 10) : fileSize - 1;

            if (start >= fileSize || end >= fileSize || start > end) {
              return new Response(null, {
                status: 416,
                headers: {
                  'Content-Range': `bytes */${fileSize}`,
                  'Accept-Ranges': 'bytes',
                  'Access-Control-Allow-Origin': '*',
                },
              });
            }

            const chunkSize = end - start + 1;
            const nodeStream = fs.createReadStream(targetPath, { start, end });
            const webStream = Readable.toWeb(nodeStream);

            return new Response(webStream as any, {
              status: 206,
              statusText: 'Partial Content',
              headers: {
                'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunkSize.toString(),
                'Content-Type': contentType,
                'Access-Control-Allow-Origin': '*',
              },
            });
          }
        }

        // Full file stream
        const nodeStream = fs.createReadStream(targetPath);
        const webStream = Readable.toWeb(nodeStream);

        return new Response(webStream as any, {
          status: 200,
          headers: {
            'Accept-Ranges': 'bytes',
            'Content-Length': fileSize.toString(),
            'Content-Type': contentType,
            'Access-Control-Allow-Origin': '*',
          },
        });
      } catch (err: any) {
        console.warn('akb-media stream error:', err);
        return new Response(err?.message || 'Media stream error', {
          status: 500,
          headers: { 'Access-Control-Allow-Origin': '*' },
        });
      }
    });
  } catch (err) {
    console.warn('akb-media protocol registration notice:', err);
  }

  setupIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
