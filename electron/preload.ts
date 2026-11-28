import { contextBridge, ipcRenderer } from 'electron';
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
};

contextBridge.exposeInMainWorld('akbStudioEnv', {
  AKB_E2E_SKIP_LOCK: process.env.AKB_E2E_SKIP_LOCK || '',
});

contextBridge.exposeInMainWorld('akbStudio', api);
