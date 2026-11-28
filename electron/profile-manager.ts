import { session, Session, app } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { Profile } from './types';
import { AppStore } from './store';
import { globalAdBlocker } from './adblocker';

export function getModernUserAgent(urlOrHost?: string): string {
  const isAccounts = urlOrHost ? isAccountsGoogle(urlOrHost) : false;
  const chromeVer = isAccounts ? (process.versions.chrome || '126.0.6478.234') : '134.0.0.0';
  if (process.platform === 'win32') {
    return `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVer} Safari/537.36`;
  }
  return `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVer} Safari/537.36`;
}

export function isGoogleHostOrUrl(urlOrHost: string): boolean {
  if (!urlOrHost) return false;
  try {
    const hostname = urlOrHost.includes('://')
      ? new URL(urlOrHost).hostname.toLowerCase()
      : urlOrHost.toLowerCase().split('/')[0];
    return hostname === 'google.com' || hostname.endsWith('.google.com');
  } catch {
    return false;
  }
}

export function isAccountsGoogle(urlOrHost: string): boolean {
  if (!urlOrHost) return false;
  try {
    const hostname = urlOrHost.includes('://')
      ? new URL(urlOrHost).hostname.toLowerCase()
      : urlOrHost.toLowerCase().split('/')[0];
    return hostname === 'accounts.google.com';
  } catch {
    return false;
  }
}

export function sanitizeUserAgent(ua: string): string {
  return ua
    .replace(/\s*Electron\/\S+/gi, '')
    .replace(/\s*AKB-Studio\/\S+/gi, '')
    .replace(/\s*akb-studio-os\/\S+/gi, '')
    .trim();
}

export type MediaStreamCallback = (details: {
  url: string;
  contentType: string;
  responseHeaders: Record<string, string[]>;
  webContentsId?: number;
}) => void;

export class ProfileManager {
  private store: AppStore;
  private sessions: Map<string, Session> = new Map();
  private socialSessions: Map<string, Session> = new Map();
  private mediaStreamCallback?: MediaStreamCallback;
  private adBlockListener?: (profileId: string, count: number) => void;

  constructor(store: AppStore) {
    this.store = store;
  }

  public setMediaStreamCallback(cb: MediaStreamCallback) {
    this.mediaStreamCallback = cb;
  }

  public setAdBlockListener(fn: (profileId: string, count: number) => void) {
    this.adBlockListener = fn;
  }

  public getUserAgent(urlOrHost?: string): string {
    return sanitizeUserAgent(getModernUserAgent(urlOrHost));
  }

  public sanitizeUserAgent(ua: string): string {
    return sanitizeUserAgent(ua);
  }

  public configureSession(sess: Session, profileId: string = 'default') {
    const userAgent = this.getUserAgent();
    // Configure user agent with language fallback for international compatibility
    sess.setUserAgent(userAgent, 'en-US,en;q=0.9');

    // Built-in Network-Level Ad & Tracker Blocker
    sess.webRequest.onBeforeRequest((details, callback) => {
      if (globalAdBlocker.shouldBlockUrl(details.url, profileId)) {
        const count = globalAdBlocker.incrementBlocked(profileId);
        if (this.adBlockListener) {
          this.adBlockListener(profileId, count);
        }
        callback({ cancel: true });
        return;
      }
      callback({});
    });

    // Register view-preload script for the session so all partitions remove navigator.webdriver
    try {
      const preloadPath = path.join(__dirname, 'view-preload.js');
      if (fs.existsSync(preloadPath)) {
        sess.setPreloads([preloadPath]);
      }
    } catch (e) {
      console.warn('Could not set preloads on session:', e);
    }

    const chromeVer = process.versions.chrome || '126.0.6478.234';
    const chromeMajor = chromeVer.split('.')[0] || '126';
    const isWin = process.platform === 'win32';
    const nativeSecChUa = `"Chromium";v="${chromeMajor}", "Google Chrome";v="${chromeMajor}", "Not_A Brand";v="24"`;
    const modernSecChUa = `"Google Chrome";v="134", "Chromium";v="134", "Not:A-Brand";v="24"`;
    const secChUaPlatform = isWin ? '"Windows"' : '"macOS"';

    // Intercept headers: Standard desktop Chrome User-Agent and sec-ch-ua headers everywhere
    // Ensures Google Drive, Gmail, YouTube, Canva always receive genuine full desktop layouts
    sess.webRequest.onBeforeSendHeaders((details, callback) => {
      const requestHeaders = { ...details.requestHeaders };
      const isAccounts = isAccountsGoogle(details.url);
      const targetUa = this.getUserAgent(details.url);
      const rawUa = requestHeaders['User-Agent'] || targetUa;
      const currentUa = rawUa.includes('iPhone') ? targetUa : (isAccounts ? rawUa : targetUa);
      requestHeaders['User-Agent'] = sanitizeUserAgent(currentUa);
      requestHeaders['sec-ch-ua'] = isAccounts ? nativeSecChUa : modernSecChUa;
      requestHeaders['sec-ch-ua-mobile'] = '?0';
      requestHeaders['sec-ch-ua-platform'] = secChUaPlatform;
      callback({ requestHeaders });
    });

    // Direct Media Stream Sniffer: watches for video streams, TikTok/IG/FB CDN URLs per tab
    sess.webRequest.onHeadersReceived((details, callback) => {
      const responseHeaders = details.responseHeaders || {};
      const lowerUrl = details.url.toLowerCase();

      // Filter out googlevideo.com ad streams and YouTube URLs
      const isExcludedHost =
        lowerUrl.includes('googlevideo.com') ||
        lowerUrl.includes('youtube.com') ||
        lowerUrl.includes('youtu.be') ||
        lowerUrl.includes('ytimg.com') ||
        lowerUrl.includes('doubleclick') ||
        lowerUrl.includes('googleadservices') ||
        lowerUrl.includes('adservice.google');

      if (isExcludedHost) {
        callback({ responseHeaders });
        return;
      }

      let contentType = '';
      let contentLength = 0;
      for (const k of Object.keys(responseHeaders)) {
        const lowerK = k.toLowerCase();
        if (lowerK === 'content-type') {
          contentType = (responseHeaders[k][0] || '').toLowerCase();
        } else if (lowerK === 'content-length') {
          contentLength = parseInt(responseHeaders[k][0] || '0', 10);
        }
      }

      // Filter out any sniffed stream under 500 KB so only real full videos are captured
      if (contentLength > 0 && contentLength < 500 * 1024) {
        callback({ responseHeaders });
        return;
      }

      const isMedia =
        details.resourceType === 'media' ||
        contentType.includes('video/') ||
        contentType.includes('application/vnd.apple.mpegurl') ||
        contentType.includes('application/x-mpegurl') ||
        /\.(mp4|m4v|webm|ts)(\?|$)/i.test(details.url) ||
        (details.url.includes('tiktokcdn') && (details.url.includes('/video/') || details.url.includes('mime_type=video_mp4'))) ||
        (details.url.includes('cdninstagram.com') && details.url.includes('.mp4')) ||
        (details.url.includes('fbcdn.net') && (details.url.includes('.mp4') || details.url.includes('bytestart')));

      if (isMedia && this.mediaStreamCallback) {
        try {
          this.mediaStreamCallback({
            url: details.url,
            contentType: contentType || 'video/mp4',
            responseHeaders,
            webContentsId: details.webContentsId,
          });
        } catch (e) {
          console.warn('mediaStreamCallback error:', e);
        }
      }

      callback({ responseHeaders });
    });

    // Ensure permissions for notifications, media (camera/microphone), audio playback,
    // and WebAuthn / Passkey (hid, usb, bluetooth, publickey-credentials-get/create)
    const allowedPermissions = [
      'media',
      'microphone',
      'camera',
      'mediaKeySystem',
      'notifications',
      'midiSysex',
      'pointerLock',
      'fullscreen',
      'clipboard-read',
      'clipboard-sanitized-write',
      'hid',
      'usb',
      'bluetooth',
      'publickey-credentials-get',
      'publickey-credentials-create',
      'webauthn',
    ];

    sess.setPermissionRequestHandler((webContents, permission, callback) => {
      callback(allowedPermissions.includes(permission));
    });

    sess.setPermissionCheckHandler((webContents, permission) => {
      return allowedPermissions.includes(permission);
    });

    // WebAuthn Passkey device & bluetooth pairing support
    sess.setDevicePermissionHandler((details) => true);
    sess.setBluetoothPairingHandler((details: any, callback: any) => {
      callback({ confirmed: true, pin: details.pin });
    });
  }

  public getSession(profileId: string): Session {
    if (this.sessions.has(profileId)) {
      return this.sessions.get(profileId)!;
    }

    // Partition key ensures full isolation and permanence across builds/restarts
    const partitionName = `persist:profile-${profileId}`;
    const sess = session.fromPartition(partitionName, { cache: true });

    this.configureSession(sess, profileId);

    this.sessions.set(profileId, sess);
    return sess;
  }

  public getSocialSession(accountId: string): Session {
    if (this.socialSessions.has(accountId)) {
      return this.socialSessions.get(accountId)!;
    }

    // Independent persistent partition for each social account (e.g. separate WhatsApp phone numbers)
    const partitionName = `persist:social-${accountId}`;
    const sess = session.fromPartition(partitionName, { cache: true });

    this.configureSession(sess, `social-${accountId}`);

    this.socialSessions.set(accountId, sess);
    return sess;
  }

  public getProfiles(): Profile[] {
    return this.store.getProfiles();
  }

  public addProfile(name: string, email: string, color?: string): Profile {
    const profiles = this.store.getProfiles();
    const id = name.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + Date.now().toString(36);
    const newProfile: Profile = {
      id,
      name,
      email,
      avatarUrl: '',
      color: color || '#10b981',
      createdAt: Date.now(),
    };
    profiles.push(newProfile);
    this.store.saveProfiles(profiles);
    return newProfile;
  }

  public updateProfile(id: string, updates: Partial<Profile>): Profile | null {
    const profiles = this.store.getProfiles();
    const index = profiles.findIndex((p) => p.id === id);
    if (index === -1) return null;

    profiles[index] = { ...profiles[index], ...updates };
    this.store.saveProfiles(profiles);
    return profiles[index];
  }

  public deleteProfile(id: string): boolean {
    let profiles = this.store.getProfiles();
    if (profiles.length <= 1) return false; // Prevent deleting the last profile
    profiles = profiles.filter((p) => p.id !== id);
    this.store.saveProfiles(profiles);
    this.sessions.delete(id);
    return true;
  }

  public async saveAvatar(targetId: string, base64Data: string, mimeType: string = 'image/png'): Promise<string> {
    const avatarsDir = this.store.getAvatarsDir();
    const ext = mimeType.includes('webp') ? 'webp' : mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : 'png';
    const filename = `${targetId}.${ext}`;
    const filePath = path.join(avatarsDir, filename);

    // Strip base64 header if present
    const base64Image = base64Data.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(base64Image, 'base64');
    await fs.promises.writeFile(filePath, buffer);

    // Return data URL for immediate renderer display and file path
    const dataUrl = `data:${mimeType};base64,${base64Image}`;

    if (targetId === 'hero-portrait') {
      this.store.saveSettings({ heroPortraitPath: filePath });
    } else {
      this.updateProfile(targetId, { avatarUrl: dataUrl, isCustomAvatar: true });
    }

    return dataUrl;
  }

  public async saveAvatarFromFile(targetId: string, sourcePath: string): Promise<string> {
    const avatarsDir = this.store.getAvatarsDir();
    const rawExt = path.extname(sourcePath).toLowerCase().replace('.', '');
    const ext = ['jpg', 'jpeg', 'png', 'webp'].includes(rawExt)
      ? rawExt === 'jpeg'
        ? 'jpg'
        : rawExt
      : 'png';
    const filename = `${targetId}.${ext}`;
    const targetPath = path.join(avatarsDir, filename);

    // Asynchronously copy directly to userData/avatars/
    await fs.promises.copyFile(sourcePath, targetPath);

    const buf = await fs.promises.readFile(targetPath);
    const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
    const dataUrl = `data:${mime};base64,${buf.toString('base64')}`;

    if (targetId === 'hero-portrait') {
      this.store.saveSettings({ heroPortraitPath: targetPath });
    } else {
      this.updateProfile(targetId, { avatarUrl: dataUrl, isCustomAvatar: true });
    }

    return dataUrl;
  }

  public getHeroPortrait(): string {
    const settings = this.store.getSettings();
    let heroPath = settings.heroPortraitPath;
    const avatarsDir = this.store.getAvatarsDir();

    if (!heroPath || !fs.existsSync(heroPath)) {
      // Check avatarsDir for any existing hero-portrait file
      for (const ext of ['png', 'jpg', 'jpeg', 'webp']) {
        const candidate = path.join(avatarsDir, `hero-portrait.${ext}`);
        if (fs.existsSync(candidate)) {
          heroPath = candidate;
          break;
        }
      }
    }

    if (heroPath && fs.existsSync(heroPath)) {
      try {
        const ext = path.extname(heroPath).toLowerCase().replace('.', '');
        const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
        const buf = fs.readFileSync(heroPath);
        return `data:${mime};base64,${buf.toString('base64')}`;
      } catch (err) {
        console.warn('Failed to read hero portrait file:', err);
      }
    }
    return '';
  }
}
