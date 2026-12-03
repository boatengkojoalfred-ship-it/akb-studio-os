export interface Profile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  isCustomAvatar?: boolean;
  color?: string;
  isSignedIn?: boolean;
  createdAt: number;
}

export type SocialPlatformId =
  | 'whatsapp'
  | 'facebook'
  | 'messenger'
  | 'instagram'
  | 'tiktok'
  | 'snapchat'
  | 'telegram'
  | 'x';

export interface SocialAccount {
  id: string;
  platformId: SocialPlatformId;
  name: string;
  url: string;
  unreadCount: number;
  avatarUrl?: string;
  isFavorite?: boolean;
  createdAt: number;
}

export interface TabInfo {
  id: string;
  profileId: string;
  url: string;
  title: string;
  favicon?: string;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  isPinned?: boolean;
  isMuted?: boolean;
  isGoogleSignIn?: boolean;
}

export interface Bookmark {
  id: string;
  profileId: string;
  title: string;
  url: string;
  favicon?: string;
  createdAt: number;
}

export interface DetectedBrowserProfile {
  browser: 'Chrome' | 'Brave' | 'Edge';
  profileFolder: string;
  displayName: string;
  email: string;
  bookmarksPath: string;
  bookmarkCount: number;
}

export interface VaultCredential {
  id: string;
  name: string;
  url: string;
  username: string;
  password: string;
  createdAt: number;
}

export interface DownloadProgress {
  id: string;
  url: string;
  title: string;
  format: 'mp4' | 'mp3';
  quality: string;
  progress: number;
  speed: string;
  eta: string;
  status: 'queued' | 'downloading' | 'converting' | 'completed' | 'error';
  outputPath?: string;
  error?: string;
  filesize?: string;
}

export interface AppSettings {
  theme: 'emerald' | 'cobalt' | 'amber' | 'crimson' | 'violet' | 'daylight';
  activeProfileId: string;
  heroPortraitPath: string;
  pinCode: string;
  touchIdEnabled: boolean;
  autoLockMinutes: number;
  openSourceEndpoints: {
    postiz: string;
    openwhispr: string;
    appflowy: string;
    nocodb: string;
    voicestudio: string;
    openGenerativeAi: string;
    seedvr2: string;
  };
  bookmarks: Array<{ id: string; title: string; url: string; icon?: string }>;
  scratchpad: string;
  promptVault: Array<{ id: string; title: string; content: string; tags: string[] }>;
}

export interface ViewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AkbStudioApi {
  getProfiles: () => Promise<Profile[]>;
  addProfile: (name: string, email: string, color?: string) => Promise<Profile>;
  updateProfile: (id: string, updates: Partial<Profile>) => Promise<Profile | null>;
  deleteProfile: (id: string) => Promise<boolean>;
  saveAvatar: (targetId: string, base64Data: string, mimeType?: string) => Promise<string>;
  pickAvatarDialog: (targetId?: string) => Promise<string | null>;
  getHeroPortrait: () => Promise<string>;

  getSettings: () => Promise<AppSettings>;
  saveSettings: (settings: Partial<AppSettings>) => Promise<AppSettings>;

  // Social Multi-Accounts
  getSocialAccounts: () => Promise<SocialAccount[]>;
  addSocialAccount: (platformId: SocialPlatformId, name: string, customUrl?: string) => Promise<SocialAccount>;
  updateSocialAccount: (id: string, updates: Partial<SocialAccount>) => Promise<SocialAccount | null>;
  deleteSocialAccount: (id: string) => Promise<boolean>;
  activateSocialAccount: (id: string) => Promise<void>;

  createTab: (profileId: string, url?: string) => Promise<TabInfo>;
  activateTab: (tabId: string) => Promise<void>;
  closeTab: (tabId: string) => Promise<void>;
  navigateTab: (tabId: string, url: string) => Promise<void>;
  goBack: (tabId: string) => Promise<void>;
  goForward: (tabId: string) => Promise<void>;
  reload: (tabId: string) => Promise<void>;
  showHomeDashboard: () => Promise<void>;
  detachViews: () => Promise<void>;
  setOverlayActive: (active: boolean) => Promise<void>;
  setDrawerOpen: (isOpen: boolean) => Promise<void>;
  setShieldOpen?: (isOpen: boolean) => Promise<void>;
  setBookmarksVisible?: (visible: boolean) => Promise<void>;
  setSplitScreen: (enabled: boolean, rightTabId?: string) => Promise<void>;
  updateViewBounds: (bounds: Partial<ViewBounds>) => Promise<void>;

  getVideoInfo: (url: string) => Promise<{ title: string; thumbnail?: string; duration?: number; uploader?: string }>;
  startDownload: (url: string, format: 'mp4' | 'mp3', quality: string, customTitle?: string) => Promise<string>;
  showInFolder: (filePath: string) => Promise<void>;
  getDownloadsDir: () => Promise<string>;

  launchStudioTool?: (options: { id: string; url?: string; title?: string }) => Promise<{
    success: boolean;
    action?: 'app' | 'tab' | 'external' | 'error';
    kind?: 'native' | 'web' | 'install';
    url?: string;
    path?: string;
    message?: string;
  }>;
  launchNativeApp?: (appName: string) => Promise<{ success: boolean; path?: string; message?: string }>;

  whatsappObserverEvent?: (payload: any) => void;

  checkScrcpy?: () => Promise<{ installed: boolean; path?: string }>;
  launchScrcpy?: (options?: { audioMode?: 'output' | 'voice-call' | 'mute'; docked?: boolean; viewportBounds?: { x: number; y: number; width: number; height: number } | null; borderless?: boolean }) => Promise<{
    launched: boolean;
    ok?: boolean;
    started?: boolean;
    pid?: number;
    message?: string;
    mode?: 'output' | 'voice-call' | 'mute';
    fallback?: boolean;
    docked?: boolean;
    borderless?: boolean;
  }>;
  stopScrcpy?: () => Promise<{ success: boolean }>;
  setScrcpyVisible?: (visible: boolean) => Promise<{ success: boolean }>;
  reportScrcpyViewport?: (bounds: { x: number; y: number; width: number; height: number } | null) => void;
  scrcpySnapViewport?: (options?: { borderless?: boolean }) => Promise<{ success: boolean; accessibilityTrusted?: boolean; hint?: string; borderless?: boolean }>;
  githubReleaseSearch?: (query: string) => Promise<{ success: boolean; message?: string; items: Array<{ repo: string; tag: string; name: string; publishedAt: string; htmlUrl: string; assets: Array<{ name: string; size: number; downloadUrl: string }> }> }>;
  githubReleaseInstallApk?: (payload: { downloadUrl: string; filename: string }) => Promise<{ success: boolean; message: string }>;
  scrcpyControl?: (action: string) => Promise<{ success: boolean; message?: string }>;
  installScrcpy?: () => Promise<{ success: boolean; message: string }>;
  androidMirrorInfo?: () => Promise<{ width: number; height: number }>;
  androidMirrorTap?: (payload: { x: number; y: number }) => Promise<{ success: boolean; message?: string }>;
  androidMirrorSwipe?: (payload: { x1: number; y1: number; x2: number; y2: number; duration: number }) => Promise<{ success: boolean; message?: string }>;
  androidMirrorText?: (text: string) => Promise<{ success: boolean; message?: string }>;
  onAndroidMirrorFrame?: (callback: (frame: ArrayBuffer) => void) => () => void;
  androidMirrorSetActive?: (active: boolean) => Promise<{ success: boolean }>;
  onAndroidMirrorError?: (callback: (message: string) => void) => () => void;
  probeStudioUrl?: (targetUrl: string) => Promise<{ active: boolean }>;

  // Studio Capture
  getCaptureSources?: () => Promise<Array<{ id: string; name: string; thumbnail: string; appIcon: string | null }>>;
  saveScreenshot?: (dataUrl: string, filename?: string) => Promise<{ success: boolean; path?: string; error?: string }>;
  saveRecording?: (buffer: ArrayBuffer, filename?: string) => Promise<{ success: boolean; path?: string; error?: string }>;
  openCapturesFolder?: () => Promise<void>;

  // Media Studio (bundled ffmpeg)
  getPathForFile?: (file: File) => string;
  mediaToolkitPickFile?: () => Promise<{ path: string; name: string } | null>;
  mediaToolkitThumbnail?: (inputPath: string) => Promise<{
    success: boolean;
    thumbnail?: string;
    duration?: string;
    durationSeconds?: number;
    hasAudio?: boolean;
    width?: number;
    height?: number;
    error?: string;
  }>;
  mediaToolkitProcess?: (opts: {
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
  }) => Promise<{ success: boolean; path?: string; error?: string }>;
  mediaToolkitOpenOutput?: (filePath: string) => Promise<void>;
  mediaToolkitOpenFolder?: () => Promise<void>;
  onMediaToolkitProgress?: (callback: (data: { time: string }) => void) => () => void;

  promptTouchID: (reason?: string) => Promise<boolean>;
  verifyPin: (pin: string) => Promise<boolean>;
  setPin: (pin: string) => Promise<AppSettings>;
  canPromptTouchID: () => Promise<boolean>;
  isE2ESkipLock?: boolean;
  setLocked: (locked: boolean) => Promise<void>;
  isLocked: () => Promise<boolean>;

  checkMicPermission?: () => Promise<boolean>;
  askMicPermission?: () => Promise<boolean>;

  // System Chrome Launcher & Google Login
  openInSystemChrome: (url?: string) => Promise<boolean>;
  openSystemChrome?: (url?: string) => Promise<boolean>;

  // Chrome Google-Session Sync (Keychain / DPAPI Cookie Bridge)
  syncChromeSession?: (profileId: string, chromeProfileFolder?: string, targetUrl?: string) => Promise<{ success: boolean; count: number; message?: string; chromeProfile?: any }>;
  detectChromeProfiles?: () => Promise<Array<{ folder: string; name: string; email: string; displayName: string; hasCookies: boolean }>>;

  // Built-in Ad & Tracker Blocker
  getBlockedAdsCount: (profileId: string) => Promise<number>;
  isAdBlockerEnabled: (profileId: string) => Promise<boolean>;
  setAdBlockerEnabled: (profileId: string, enabled: boolean) => Promise<boolean>;
  onAdBlockCountUpdated?: (callback: (data: { profileId: string; count: number }) => void) => () => void;

  // Bookmarks Bar & Star Management
  getBookmarks: (profileId: string) => Promise<Bookmark[]>;
  addBookmark: (profileId: string, bookmark: { title: string; url: string; favicon?: string }) => Promise<Bookmark>;
  removeBookmark: (profileId: string, idOrUrl: string) => Promise<boolean>;
  updateBookmark: (profileId: string, id: string, updates: Partial<Bookmark>) => Promise<Bookmark | null>;

  // Browser Importer & Vault
  detectBrowserProfiles: () => Promise<DetectedBrowserProfile[]>;
  importBrowserBookmarks: (bookmarksPath: string, profileId: string) => Promise<Bookmark[]>;
  importBookmarksDialog: (profileId: string) => Promise<Bookmark[]>;
  importPasswordsDialog: () => Promise<VaultCredential[]>;
  getVaultCredentials: () => Promise<VaultCredential[]>;
  deleteVaultCredential: (id: string) => Promise<boolean>;

  onTabUpdated: (callback: (tab: TabInfo) => void) => () => void;
  onActiveTabChanged: (callback: (tabId: string | null) => void) => () => void;
  onOpenNewTabRequested: (callback: (data: { url: string; profileId: string }) => void) => () => void;
  onDownloadProgress: (callback: (item: DownloadProgress) => void) => () => void;
  onTriggerDownload: (callback: (data: { url: string }) => void) => () => void;
  onLockTriggered: (callback: () => void) => () => void;
  onToggleTheme: (callback: () => void) => () => void;
  onOpenSettingsRequested?: (callback: () => void) => () => void;
  onOpenDictationRequested?: (callback: () => void) => () => void;

  // Social Multi-Accounts Listeners
  onSocialUnreadUpdated: (callback: (data: { accountId: string; unreadCount: number; title: string }) => void) => () => void;
  onActiveSocialAccountChanged: (callback: (accountId: string | null) => void) => () => void;
  onScrcpyStatusUpdated?: (callback: (data: { note: string; mode: 'output' | 'voice-call' | 'mute'; fallback: boolean }) => void) => () => void;
  onChatNotificationPopup?: (callback: (data: { accountId: string | null; accountName: string; sender: string; text: string; timestamp: number; title: string; body: string; url?: string }) => void) => () => void;
  onFocusAccount?: (callback: (data: { accountId: string | null }) => void) => () => void;
}

declare global {
  interface Window {
    akbStudio: AkbStudioApi;
    akbStudioEnv?: {
      AKB_E2E_SKIP_LOCK?: string;
    };
  }
}
