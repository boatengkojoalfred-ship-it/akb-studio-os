import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { Profile, TabInfo, DownloadProgress, AppSettings, ViewBounds } from './types';

// Remove navigator.webdriver
try {
  Object.defineProperty(navigator, 'webdriver', {
    get: () => undefined,
    configurable: true,
  });
} catch (e) {}

export const api = {
  // Profiles
  getProfiles: (): Promise<Profile[]> => ipcRenderer.invoke('get-profiles'),
  addProfile: (name: string, email: string, color?: string): Promise<Profile> =>
    ipcRenderer.invoke('add-profile', { name, email, color }),
  updateProfile: (id: string, updates: Partial<Profile>): Promise<Profile | null> =>
    ipcRenderer.invoke('update-profile', { id, updates }),
  deleteProfile: (id: string): Promise<boolean> => ipcRenderer.invoke('delete-profile', id),
  saveAvatar: (targetId: string, base64Data: string, mimeType?: string): Promise<string> =>
    ipcRenderer.invoke('save-avatar', { targetId, base64Data, mimeType }),
  pickAvatarDialog: (targetId?: string): Promise<string | null> =>
    ipcRenderer.invoke('pick-avatar-dialog', targetId),
  getHeroPortrait: (): Promise<string> => ipcRenderer.invoke('get-hero-portrait'),

  // Settings
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('save-settings', settings),

  // Social Multi-Accounts
  getSocialAccounts: () => ipcRenderer.invoke('get-social-accounts'),
  addSocialAccount: (platformId: string, name: string, customUrl?: string) =>
    ipcRenderer.invoke('add-social-account', { platformId, name, customUrl }),
  updateSocialAccount: (id: string, updates: any) =>
    ipcRenderer.invoke('update-social-account', { id, updates }),
  deleteSocialAccount: (id: string) => ipcRenderer.invoke('delete-social-account', id),
  activateSocialAccount: (id: string) => ipcRenderer.invoke('activate-social-account', id),
  whatsappObserverEvent: (payload: any): void => {
    ipcRenderer.send('whatsapp-observer-event', payload);
  },
  setDrawerOpen: (isOpen: boolean) => ipcRenderer.invoke('set-drawer-open', isOpen),
  setShieldOpen: (isOpen: boolean) => ipcRenderer.invoke('set-shield-open', isOpen),
  setBookmarksVisible: (visible: boolean) => ipcRenderer.invoke('set-bookmarks-visible', visible),

  // Browser Tabs & WebContentsView
  createTab: (profileId: string, url?: string): Promise<TabInfo> =>
    ipcRenderer.invoke('create-tab', { profileId, url }),
  activateTab: (tabId: string): Promise<void> => ipcRenderer.invoke('activate-tab', tabId),
  closeTab: (tabId: string): Promise<void> => ipcRenderer.invoke('close-tab', tabId),
  navigateTab: (tabId: string, url: string): Promise<void> =>
    ipcRenderer.invoke('navigate-tab', { tabId, url }),
  goBack: (tabId: string): Promise<void> => ipcRenderer.invoke('go-back', tabId),
  goForward: (tabId: string): Promise<void> => ipcRenderer.invoke('go-forward', tabId),
  reload: (tabId: string): Promise<void> => ipcRenderer.invoke('reload-tab', tabId),
  showHomeDashboard: (): Promise<void> => ipcRenderer.invoke('show-home-dashboard'),
  detachViews: (): Promise<void> => ipcRenderer.invoke('detach-views'),
  setOverlayActive: (active: boolean): Promise<void> => ipcRenderer.invoke('set-overlay-active', active),
  setSplitScreen: (enabled: boolean, rightTabId?: string): Promise<void> =>
    ipcRenderer.invoke('set-split-screen', { enabled, rightTabId }),
  updateViewBounds: (bounds: Partial<ViewBounds>): Promise<void> =>
    ipcRenderer.invoke('update-view-bounds', bounds),

  // Video Downloader
  getVideoInfo: (url: string): Promise<{ title: string; thumbnail?: string; duration?: number; uploader?: string }> =>
    ipcRenderer.invoke('get-video-info', url),
  startDownload: (url: string, format: 'mp4' | 'mp3', quality: string, customTitle?: string): Promise<string> =>
    ipcRenderer.invoke('start-download', { url, format, quality, customTitle }),
  showInFolder: (filePath: string): Promise<void> => ipcRenderer.invoke('show-in-folder', filePath),
  getDownloadsDir: (): Promise<string> => ipcRenderer.invoke('get-downloads-dir'),

  // Touch ID & PIN Lock
  isE2ESkipLock: process.env.AKB_E2E_SKIP_LOCK === '1',
  promptTouchID: (reason?: string): Promise<boolean> => ipcRenderer.invoke('prompt-touch-id', reason),
  verifyPin: (pin: string): Promise<boolean> => ipcRenderer.invoke('verify-pin', pin),
  setPin: (pin: string): Promise<AppSettings> => ipcRenderer.invoke('set-pin', pin),
  canPromptTouchID: (): Promise<boolean> => ipcRenderer.invoke('can-prompt-touch-id'),
  setLocked: (locked: boolean): Promise<void> => ipcRenderer.invoke('set-locked', locked),
  isLocked: (): Promise<boolean> => ipcRenderer.invoke('is-locked'),

  // Microphone permissions
  checkMicPermission: (): Promise<boolean> => ipcRenderer.invoke('check-mic-permission'),
  askMicPermission: (): Promise<boolean> => ipcRenderer.invoke('ask-mic-permission'),

  // System Chrome Launcher for Google / Gmail login
  openInSystemChrome: (url?: string): Promise<boolean> =>
    ipcRenderer.invoke('open-system-chrome', url),
  openSystemChrome: (url?: string): Promise<boolean> =>
    ipcRenderer.invoke('open-system-chrome', url),

  // Chrome Google-Session Sync (Keychain / DPAPI cookie bridge)
  syncChromeSession: (profileId: string, chromeProfileFolder?: string, targetUrl?: string): Promise<any> =>
    ipcRenderer.invoke('sync-chrome-session', { profileId, chromeProfileFolder, targetUrl }),
  detectChromeProfiles: (): Promise<any[]> =>
    ipcRenderer.invoke('detect-chrome-profiles'),

  // Ad & Tracker Blocker
  getBlockedAdsCount: (profileId: string): Promise<number> =>
    ipcRenderer.invoke('get-blocked-ads-count', profileId),
  isAdBlockerEnabled: (profileId: string): Promise<boolean> =>
    ipcRenderer.invoke('is-adblocker-enabled', profileId),
  setAdBlockerEnabled: (profileId: string, enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke('set-adblocker-enabled', { profileId, enabled }),

  // Bookmarks
  getBookmarks: (profileId: string): Promise<any[]> =>
    ipcRenderer.invoke('get-bookmarks', profileId),
  addBookmark: (profileId: string, bookmark: { title: string; url: string; favicon?: string }): Promise<any> =>
    ipcRenderer.invoke('add-bookmark', { profileId, bookmark }),
  removeBookmark: (profileId: string, idOrUrl: string): Promise<boolean> =>
    ipcRenderer.invoke('remove-bookmark', { profileId, idOrUrl }),
  updateBookmark: (profileId: string, id: string, updates: any): Promise<any> =>
    ipcRenderer.invoke('update-bookmark', { profileId, id, updates }),

  // Browser Importer & Vault
  detectBrowserProfiles: (): Promise<any[]> =>
    ipcRenderer.invoke('detect-browser-profiles'),
  importBrowserBookmarks: (bookmarksPath: string, profileId: string): Promise<any[]> =>
    ipcRenderer.invoke('import-browser-bookmarks', { bookmarksPath, profileId }),
  importBookmarksDialog: (profileId: string): Promise<any[]> =>
    ipcRenderer.invoke('import-bookmarks-dialog', profileId),
  importPasswordsDialog: (): Promise<any[]> =>
    ipcRenderer.invoke('import-passwords-dialog'),
  getVaultCredentials: (): Promise<any[]> =>
    ipcRenderer.invoke('get-vault-credentials'),
  deleteVaultCredential: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('delete-vault-credential', id),

  // Android Mirror (scrcpy)
  checkScrcpy: (): Promise<{ installed: boolean; path?: string }> =>
    ipcRenderer.invoke('check-scrcpy'),
  launchScrcpy: (options?: { audioMode?: 'output' | 'voice-call' | 'mute'; docked?: boolean; viewportBounds?: { x: number; y: number; width: number; height: number } | null; borderless?: boolean }): Promise<{
    launched: boolean;
    pid?: number;
    message?: string;
    mode?: 'output' | 'voice-call' | 'mute';
    fallback?: boolean;
    docked?: boolean;
    borderless?: boolean;
    ok?: boolean;
    started?: boolean;
  }> => ipcRenderer.invoke('launch-scrcpy', options),
  stopScrcpy: (): Promise<{ success: boolean }> =>
    ipcRenderer.invoke('stop-scrcpy'),
  setScrcpyVisible: (visible: boolean): Promise<{ success: boolean }> =>
    ipcRenderer.invoke('set-scrcpy-visible', visible),
  reportScrcpyViewport: (bounds: { x: number; y: number; width: number; height: number } | null): void => {
    ipcRenderer.send('report-scrcpy-viewport', bounds);
  },
  scrcpySnapViewport: (): Promise<{ success: boolean; accessibilityTrusted?: boolean; hint?: string }> => ipcRenderer.invoke('scrcpy-snap-viewport'),
  githubReleaseSearch: (query: string): Promise<{ success: boolean; message?: string; items: any[] }> =>
    ipcRenderer.invoke('github-release-search', query),
  githubReleaseInstallApk: (payload: { downloadUrl: string; filename: string }): Promise<{ success: boolean; message: string }> =>
    ipcRenderer.invoke('github-release-install-apk', payload),
  scrcpyControl: (action: string): Promise<{ success: boolean; message?: string }> =>
    ipcRenderer.invoke('scrcpy-control', action),
  installScrcpy: (): Promise<{ success: boolean; message: string }> =>
    ipcRenderer.invoke('install-scrcpy'),
  androidMirrorInfo: (): Promise<{ width: number; height: number }> =>
    ipcRenderer.invoke('android-mirror-info'),
  androidMirrorTap: (payload: { x: number; y: number }): Promise<{ success: boolean; message?: string }> =>
    ipcRenderer.invoke('android-mirror-tap', payload),
  androidMirrorSwipe: (payload: { x1: number; y1: number; x2: number; y2: number; duration: number }): Promise<{ success: boolean; message?: string }> =>
    ipcRenderer.invoke('android-mirror-swipe', payload),
  androidMirrorText: (text: string): Promise<{ success: boolean; message?: string }> =>
    ipcRenderer.invoke('android-mirror-text', text),
  onAndroidMirrorFrame: (callback: (frame: ArrayBuffer) => void) => {
    const sub = (_: any, frame: ArrayBuffer) => callback(frame);
    ipcRenderer.on('android-mirror-frame', sub);
    return () => ipcRenderer.removeListener('android-mirror-frame', sub);
  },
  androidMirrorSetActive: (active: boolean): Promise<{ success: boolean }> => ipcRenderer.invoke('android-mirror-set-active', active),
  onAndroidMirrorError: (callback: (message: string) => void) => {
    const sub = (_: any, message: string) => callback(message);
    ipcRenderer.on('android-mirror-error', sub);
    return () => ipcRenderer.removeListener('android-mirror-error', sub);
  },
  probeStudioUrl: (targetUrl: string): Promise<{ active: boolean }> =>
    ipcRenderer.invoke('probe-studio-url', targetUrl),

  launchStudioTool: (options: { id: string; url?: string; title?: string }): Promise<{
    success: boolean;
    action?: 'app' | 'tab' | 'external' | 'error';
    kind?: 'native' | 'web' | 'install';
    url?: string;
    path?: string;
    message?: string;
  }> => ipcRenderer.invoke('launch-studio-tool', options),
  launchNativeApp: (appName: string): Promise<{ success: boolean; path?: string; message?: string }> =>
    ipcRenderer.invoke('launch-native-app', appName),

  // Studio Capture
  getCaptureSources: (): Promise<Array<{ id: string; name: string; thumbnail: string; appIcon: string | null }>> =>
    ipcRenderer.invoke('get-capture-sources'),
  saveScreenshot: (dataUrl: string, filename?: string): Promise<{ success: boolean; path?: string; error?: string }> =>
    ipcRenderer.invoke('save-screenshot', { dataUrl, filename }),
  saveRecording: (buffer: ArrayBuffer, filename?: string): Promise<{ success: boolean; path?: string; error?: string }> =>
    ipcRenderer.invoke('save-recording', { buffer, filename }),
  openCapturesFolder: (): Promise<void> =>
    ipcRenderer.invoke('open-captures-folder'),

  // Media Toolkit
  getPathForFile: (file: File): string => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  mediaToolkitPickFile: (): Promise<{ path: string; name: string } | null> =>
    ipcRenderer.invoke('media-toolkit-pick-file'),
  mediaToolkitThumbnail: (inputPath: string): Promise<{
    success: boolean;
    thumbnail?: string;
    duration?: string;
    durationSeconds?: number;
    hasAudio?: boolean;
    width?: number;
    height?: number;
    error?: string;
  }> => ipcRenderer.invoke('media-toolkit-thumbnail', inputPath),
  mediaToolkitProcess: (opts: {
    inputPath: string;
    operation:
      | 'trim'
      | 'compress'
      | 'crop'
      | 'extract-audio'
      | 'multi-cut-join'
      | 'shrink'
      | 'crop-social'
      | 'speed'
      | 'rotate-flip'
      | 'audio-mixer'
      | 'still';
    trimStart?: string;
    trimEnd?: string;
    quality?: '1080p' | '720p' | '480p';
    outputName?: string;
    segments?: Array<{ start: number; end: number }>;
    duration?: number;
    hasAudio?: boolean;
    cropMode?: 'center' | 'top' | 'bottom' | 'titlebar';
    titleText?: string;
    speed?: number;
    rotation?: 0 | 90 | 180 | 270;
    flip?: 'none' | 'horizontal' | 'vertical';
    volume?: number;
    fadeIn?: number;
    fadeOut?: number;
    stillFormat?: 'png' | 'gif';
    stillTime?: string;
    fps?: number;
  }): Promise<{ success: boolean; path?: string; error?: string }> =>
    ipcRenderer.invoke('media-toolkit-process', opts),
  mediaToolkitOpenOutput: (filePath: string): Promise<void> =>
    ipcRenderer.invoke('media-toolkit-open-output', filePath),
  mediaToolkitOpenFolder: (): Promise<void> =>
    ipcRenderer.invoke('media-toolkit-open-folder'),
  onMediaToolkitProgress: (callback: (data: { time: string }) => void) => {
    const sub = (_: any, data: { time: string }) => callback(data);
    ipcRenderer.on('media-toolkit-progress', sub);
    return () => ipcRenderer.removeListener('media-toolkit-progress', sub);
  },

  // Event Listeners
  onAdBlockCountUpdated: (callback: (data: { profileId: string; count: number }) => void) => {
    const sub = (_: any, data: { profileId: string; count: number }) => callback(data);
    ipcRenderer.on('adblock-count-updated', sub);
    return () => ipcRenderer.removeListener('adblock-count-updated', sub);
  },
  onOpenSettingsRequested: (callback: () => void) => {
    const sub = () => callback();
    ipcRenderer.on('open-settings-requested', sub);
    return () => ipcRenderer.removeListener('open-settings-requested', sub);
  },
  onOpenDictationRequested: (callback: () => void) => {
    const sub = () => callback();
    ipcRenderer.on('open-dictation-requested', sub);
    return () => ipcRenderer.removeListener('open-dictation-requested', sub);
  },
  onTabUpdated: (callback: (tab: TabInfo) => void) => {
    const sub = (_: any, tab: TabInfo) => callback(tab);
    ipcRenderer.on('tab-updated', sub);
    return () => ipcRenderer.removeListener('tab-updated', sub);
  },
  onActiveTabChanged: (callback: (tabId: string | null) => void) => {
    const sub = (_: any, tabId: string | null) => callback(tabId);
    ipcRenderer.on('active-tab-changed', sub);
    return () => ipcRenderer.removeListener('active-tab-changed', sub);
  },
  onOpenNewTabRequested: (callback: (data: { url: string; profileId: string }) => void) => {
    const sub = (_: any, data: { url: string; profileId: string }) => callback(data);
    ipcRenderer.on('open-new-tab-requested', sub);
    return () => ipcRenderer.removeListener('open-new-tab-requested', sub);
  },
  onDownloadProgress: (callback: (item: DownloadProgress) => void) => {
    const sub = (_: any, item: DownloadProgress) => callback(item);
    ipcRenderer.on('download-progress', sub);
    return () => ipcRenderer.removeListener('download-progress', sub);
  },
  onTriggerDownload: (callback: (data: { url: string }) => void) => {
    const sub = (_: any, data: { url: string }) => callback(data);
    ipcRenderer.on('trigger-download', sub);
    return () => ipcRenderer.removeListener('trigger-download', sub);
  },
  onLockTriggered: (callback: () => void) => {
    const sub = () => callback();
    ipcRenderer.on('lock-app', sub);
    return () => ipcRenderer.removeListener('lock-app', sub);
  },
  onToggleTheme: (callback: () => void) => {
    const sub = () => callback();
    ipcRenderer.on('toggle-theme', sub);
    return () => ipcRenderer.removeListener('toggle-theme', sub);
  },

  // Social Accounts Listeners
  onSocialUnreadUpdated: (callback: (data: { accountId: string; unreadCount: number; title: string }) => void) => {
    const sub = (_: any, data: { accountId: string; unreadCount: number; title: string }) => callback(data);
    ipcRenderer.on('social-unread-updated', sub);
    return () => ipcRenderer.removeListener('social-unread-updated', sub);
  },
  onActiveSocialAccountChanged: (callback: (accountId: string | null) => void) => {
    const sub = (_: any, accountId: string | null) => callback(accountId);
    ipcRenderer.on('active-social-account-changed', sub);
    return () => ipcRenderer.removeListener('active-social-account-changed', sub);
  },
  onScrcpyStatusUpdated: (callback: (data: { note: string; mode: 'output' | 'voice-call' | 'mute'; fallback: boolean }) => void) => {
    const sub = (_: any, data: { note: string; mode: 'output' | 'voice-call' | 'mute'; fallback: boolean }) => callback(data);
    ipcRenderer.on('scrcpy-status-updated', sub);
    return () => ipcRenderer.removeListener('scrcpy-status-updated', sub);
  },
  onChatNotificationPopup: (callback: (data: { accountId: string | null; accountName: string; sender: string; text: string; timestamp: number; title: string; body: string; url?: string }) => void) => {
    const sub = (_: any, data: any) => callback(data);
    ipcRenderer.on('chat-notification-popup', sub);
    return () => ipcRenderer.removeListener('chat-notification-popup', sub);
  },
  onFocusAccount: (callback: (data: { accountId: string | null }) => void) => {
    const sub = (_: any, data: { accountId: string | null }) => callback(data);
    ipcRenderer.on('focus-account', sub);
    return () => ipcRenderer.removeListener('focus-account', sub);
  },
};

contextBridge.exposeInMainWorld('akbStudioEnv', {
  AKB_E2E_SKIP_LOCK: process.env.AKB_E2E_SKIP_LOCK || '',
});

contextBridge.exposeInMainWorld('akbStudio', api);
