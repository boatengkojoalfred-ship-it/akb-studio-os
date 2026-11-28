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
  zoomLevel?: number;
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

export interface SniffedMedia {
  url: string;
  pageUrl: string;
  tabId?: string;
  contentType: string;
  referer: string;
  timestamp: number;
}

export interface AppSettings {
  theme: 'daylight' | 'emerald';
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
