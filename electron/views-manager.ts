import { BrowserWindow, WebContentsView, BrowserView, Menu, MenuItem, clipboard, app } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { pathToFileURL } from 'url';
import { TabInfo, ViewBounds, SocialAccount, SniffedMedia } from './types';
import { ProfileManager, sanitizeUserAgent, isAccountsGoogle } from './profile-manager';
import { AppStore } from './store';
import { globalAdBlocker } from './adblocker';
import { globalChromeSessionSync } from './chrome-session-sync';

export interface TabInstance {
  id: string;
  profileId: string;
  url: string;
  originalUrl?: string;
  fallbackSlug?: string;
  title: string;
  favicon: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  isGoogleSignIn?: boolean;
  view: any; // WebContentsView or BrowserView
}

export interface SocialViewInstance {
  account: SocialAccount;
  view: any;
  unreadCount: number;
  title: string;
  isLoaded: boolean;
}

export class ViewsManager {
  private window: BrowserWindow;
  private profileManager: ProfileManager;
  private store: AppStore;
  private tabs: Map<string, TabInstance> = new Map();
  private socialViews: Map<string, SocialViewInstance> = new Map();
  private lastEmittedState: Map<string, string> = new Map();
  private activeTabId: string | null = null;
  private activeSocialAccountId: string | null = null;
  private splitRightTabId: string | null = null;
  private isSplitScreen: boolean = false;
  private isHomeDashboard: boolean = true;
  private isDrawerOpen: boolean = false;
  private isShieldPopoverOpen: boolean = false;
  private drawerWidth: number = 420;
  private bounds: ViewBounds = { x: 260, y: 114, width: 1100, height: 716 };
  private isBookmarksBarVisible: boolean = true;
  private useWebContentsView: boolean = typeof WebContentsView !== 'undefined';
  private isUpdatingBounds: boolean = false;
  private isOverlayActive: boolean = false;
  private isLocked: boolean = process.env.AKB_E2E_SKIP_LOCK === '1' ? false : true;
  private sniffedStreams: Map<string, SniffedMedia> = new Map();
  private latestSniffedStream: SniffedMedia | null = null;

  constructor(window: BrowserWindow, profileManager: ProfileManager, store: AppStore) {
    this.window = window;
    this.profileManager = profileManager;
    this.store = store;

    // Connect Direct Media Stream Sniffer
    this.profileManager.setMediaStreamCallback((media) => {
      this.handleSniffedMedia(media);
    });

    this.window.on('resize', () => {
      this.updateViewBounds();
    });
  }

  private handleSniffedMedia(media: {
    url: string;
    contentType: string;
    responseHeaders: Record<string, string[]>;
    webContentsId?: number;
  }) {
    const lowerMediaUrl = (media.url || '').toLowerCase();
    // Exclude googlevideo ad streams, YouTube streams, and ad trackers
    if (
      lowerMediaUrl.includes('googlevideo.com') ||
      lowerMediaUrl.includes('youtube.com') ||
      lowerMediaUrl.includes('youtu.be') ||
      lowerMediaUrl.includes('ytimg.com') ||
      lowerMediaUrl.includes('doubleclick') ||
      lowerMediaUrl.includes('googleadservices')
    ) {
      return;
    }

    let pageUrl = '';
    let tabId = '';

    if (media.webContentsId) {
      for (const [id, tab] of this.tabs.entries()) {
        if (tab.view && !tab.view.webContents.isDestroyed() && tab.view.webContents.id === media.webContentsId) {
          pageUrl = tab.url;
          tabId = id;
          break;
        }
      }
      if (!pageUrl) {
        for (const [id, sv] of this.socialViews.entries()) {
          if (sv.view && !sv.view.webContents.isDestroyed() && sv.view.webContents.id === media.webContentsId) {
            pageUrl = sv.account?.url || '';
            break;
          }
        }
      }
    }

    if (!pageUrl && this.activeTabId) {
      const active = this.tabs.get(this.activeTabId);
      if (active) {
        pageUrl = active.url;
        tabId = this.activeTabId;
      }
    }

    const lowerPageUrl = (pageUrl || '').toLowerCase();
    if (lowerPageUrl.includes('youtube.com') || lowerPageUrl.includes('youtu.be')) {
      return;
    }

    let referer = '';
    try {
      if (pageUrl) {
        const u = new URL(pageUrl);
        referer = `${u.origin}/`;
      }
    } catch {}

    const sniffed: SniffedMedia = {
      url: media.url,
      pageUrl,
      tabId,
      contentType: media.contentType,
      referer: referer || 'https://www.tiktok.com/',
      timestamp: Date.now(),
    };

    if (pageUrl) {
      this.sniffedStreams.set(this.normalizeUrl(pageUrl), sniffed);
    }
    if (tabId) {
      this.sniffedStreams.set(tabId, sniffed);
    }
    this.latestSniffedStream = sniffed;
  }

  public getCapturedMedia(pageUrlOrTabId?: string): SniffedMedia | null {
    if (pageUrlOrTabId) {
      const lower = pageUrlOrTabId.toLowerCase();
      if (lower.includes('youtube.com') || lower.includes('youtu.be') || lower.includes('googlevideo.com')) {
        return null;
      }
      const clean = this.normalizeUrl(pageUrlOrTabId);
      if (this.sniffedStreams.has(clean)) {
        return this.sniffedStreams.get(clean)!;
      }
      for (const [key, stream] of this.sniffedStreams.entries()) {
        if (key && (clean.includes(key) || key.includes(clean))) {
          return stream;
        }
      }
    }
    if (this.activeTabId && this.sniffedStreams.has(this.activeTabId)) {
      const stream = this.sniffedStreams.get(this.activeTabId)!;
      const lowerStream = (stream?.url || '').toLowerCase();
      if (!lowerStream.includes('googlevideo.com') && !lowerStream.includes('youtube.com')) {
        return stream;
      }
    }
    if (this.latestSniffedStream) {
      const lower = (this.latestSniffedStream.url || '').toLowerCase();
      if (!lower.includes('googlevideo.com') && !lower.includes('youtube.com')) {
        return this.latestSniffedStream;
      }
    }
    return null;
  }

  private normalizeUrl(u: string): string {
    try {
      const parsed = new URL(u);
      return `${parsed.hostname}${parsed.pathname}`.toLowerCase();
    } catch {
      return (u || '').toLowerCase().trim();
    }
  }

  public setBounds(bounds: Partial<ViewBounds>) {
    this.bounds = { ...this.bounds, ...bounds };
    this.updateViewBounds();
  }

  public setLocked(locked: boolean) {
    this.isLocked = locked;
    if (locked) {
      this.detachAllViews();
    } else {
      this.updateViewBounds();
    }
  }

  public getIsLocked(): boolean {
    return this.isLocked;
  }

  public setDrawerOpen(isOpen: boolean) {
    this.isDrawerOpen = isOpen;
    this.updateViewBounds();
  }

  public setShieldPopoverOpen(isOpen: boolean) {
    this.isShieldPopoverOpen = isOpen;
    this.updateViewBounds();
  }

  public setBookmarksBarVisible(visible: boolean) {
    this.isBookmarksBarVisible = visible;
    this.updateViewBounds();
  }

  public getIsBookmarksBarVisible(): boolean {
    return this.isBookmarksBarVisible;
  }

  public applyUserAgentForUrl(wc: any, url: string) {
    if (!wc || wc.isDestroyed()) return;
    try {
      const targetUa = this.profileManager.getUserAgent(url);
      if (wc.getUserAgent() !== targetUa) {
        wc.setUserAgent(targetUa, 'en-US,en;q=0.9');
      }
    } catch (e) {
      console.warn('Could not apply User-Agent for url:', e);
    }
  }

  public injectGoogleSignInOverlay(tab: TabInstance) {
    if (!tab || !tab.view) return;
    const wc = tab.view.webContents;
    if (!wc || wc.isDestroyed()) return;

    const profile = this.profileManager.getProfiles().find((p) => p.id === tab.profileId);
    const matched = globalChromeSessionSync.findBestChromeProfile(
      profile || { id: tab.profileId, name: tab.profileId }
    );
    const chromeFolder = matched ? matched.folder : 'Default';
    const chromeLabel = matched ? `${matched.displayName || matched.folder}` : 'System Google Chrome';
    const profileName = profile ? profile.name : tab.profileId;

    const code = `
      (function() {
        if (document.getElementById('akb-google-session-overlay-root')) return;

        var style = document.createElement('style');
        style.textContent = \`
          @keyframes akbFadeIn {
            from { opacity: 0; transform: scale(0.97); }
            to { opacity: 1; transform: scale(1); }
          }
          @keyframes akbSpin {
            to { transform: rotate(360deg); }
          }
          .akb-spin {
            animation: akbSpin 0.8s linear infinite !important;
          }
        \`;
        (document.head || document.documentElement).appendChild(style);

        var overlay = document.createElement('div');
        overlay.id = 'akb-google-session-overlay-root';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(10,15,29,0.85);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#f1f5f9;animation:akbFadeIn 0.2s ease-out;padding:16px;box-sizing:border-box;';

        overlay.innerHTML = \`
          <div style="background:linear-gradient(145deg,#131c2e,#0a0f1d);border:1px solid rgba(16,185,129,0.35);box-shadow:0 25px 50px -12px rgba(0,0,0,0.8),0 0 30px rgba(16,185,129,0.15);border-radius:24px;width:100%;max-width:470px;padding:28px 24px;box-sizing:border-box;text-align:center;position:relative;">
            
            <button id="akb-btn-close-overlay" style="position:absolute;top:16px;right:16px;background:none;border:none;color:#64748b;cursor:pointer;padding:6px;border-radius:8px;" title="Dismiss overlay">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>

            <div style="display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:9999px;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.3);color:#10b981;font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;margin-bottom:14px;">
              <span style="width:6px;height:6px;border-radius:50%;background:#10b981;box-shadow:0 0 8px #10b981;"></span>
              Chrome Google-Session Sync
            </div>

            <div style="display:flex;align-items:center;justify-content:center;gap:12px;margin-bottom:14px;">
              <div style="width:44px;height:44px;border-radius:12px;background:rgba(255,255,255,0.06);display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,0.1);">
                <svg width="24" height="24" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z"/><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"/><path fill="#FBBC05" d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.3 0-.8.2-1.6.4-2.3L1.9 7.3C.7 9.7 0 12.3 0 15s.7 5.3 1.9 7.7l3.7-2.9z"/><path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16c1.8 3.7 5.6 7 10.1 7z"/></svg>
              </div>
              <div style="width:24px;height:2px;background:linear-gradient(90deg, #3b82f6, #10b981);"></div>
              <div style="width:44px;height:44px;border-radius:12px;background:rgba(16,185,129,0.12);display:flex;align-items:center;justify-content:center;border:1px solid rgba(16,185,129,0.3);">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="21.17" y1="8" x2="12" y2="8"/><line x1="3.95" y1="6.06" x2="8.54" y2="14"/><line x1="10.88" y1="21.94" x2="15.46" y2="14"/></svg>
              </div>
            </div>

            <h2 style="margin:0 0 8px 0;font-size:19px;font-weight:700;color:#ffffff;letter-spacing:-0.02em;">
              Google Sign-In Protected
            </h2>
            <p style="margin:0 0 16px 0;font-size:12.5px;line-height:1.5;color:#94a3b8;">
              Google blocks embedded webviews from signing in directly. AKB Studio OS lets you sign in with passkeys and phone prompts in system Chrome, then syncs your active session instantly!
            </p>

            <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:10px 14px;margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;text-align:left;">
              <div>
                <div style="font-size:9.5px;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;font-weight:600;">Workspace Profile</div>
                <div style="font-size:12.5px;font-weight:600;color:#e2e8f0;margin-top:1px;">${profileName}</div>
              </div>
              <div style="text-align:right;">
                <div style="font-size:9.5px;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;font-weight:600;">Chrome Sync Target</div>
                <div style="font-size:12px;font-weight:700;color:#10b981;margin-top:1px;font-family:monospace;">${chromeLabel}</div>
              </div>
            </div>

            <button id="akb-btn-open-chrome" style="width:100%;margin-bottom:10px;padding:12px 16px;border-radius:12px;background:#10b981;border:none;color:#ffffff;font-size:13px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 8px 16px -4px rgba(16,185,129,0.3);transition:all 0.15s ease;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="21.17" y1="8" x2="12" y2="8"/><line x1="3.95" y1="6.06" x2="8.54" y2="14"/><line x1="10.88" y1="21.94" x2="15.46" y2="14"/></svg>
              <span>Open Google Login in Chrome (Passkey & Phone Prompt Ready)</span>
            </button>

            <button id="akb-btn-sync-session" style="width:100%;padding:12px 16px;border-radius:12px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);color:#f8fafc;font-size:13px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;transition:all 0.15s ease;">
              <svg id="akb-sync-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2"/></svg>
              <span id="akb-sync-label">Import / Sync Google Session from Chrome</span>
            </button>

            <div style="margin-top:14px;display:flex;align-items:center;justify-content:space-between;font-size:10.5px;color:#64748b;">
              <span>AES-128 Decrypted • Zero Logouts</span>
              <span id="akb-status-text" style="color:#10b981;">Ready</span>
            </div>
          </div>
        \`;

        (document.body || document.documentElement).appendChild(overlay);

        var btnOpen = document.getElementById('akb-btn-open-chrome');
        var btnSync = document.getElementById('akb-btn-sync-session');
        var btnClose = document.getElementById('akb-btn-close-overlay');
        var syncIcon = document.getElementById('akb-sync-icon');
        var syncLabel = document.getElementById('akb-sync-label');
        var statusText = document.getElementById('akb-status-text');

        if (btnClose) {
          btnClose.onclick = function() {
            overlay.remove();
          };
        }

        if (btnOpen) {
          btnOpen.onclick = function() {
            window.postMessage({
              type: 'AKB_OPEN_SYSTEM_CHROME',
              url: 'https://accounts.google.com/ServiceLogin?continue=https://mail.google.com'
            }, '*');
            statusText.textContent = 'Chrome opened — sign in, then click Sync below!';
            statusText.style.color = '#38bdf8';
          };
        }

        if (btnSync) {
          btnSync.onclick = function() {
            btnSync.style.pointerEvents = 'none';
            btnSync.style.opacity = '0.7';
            if (syncIcon) syncIcon.classList.add('akb-spin');
            syncLabel.textContent = 'Syncing session from Chrome...';
            statusText.textContent = 'Decrypting Keychain cookies...';

            window.postMessage({
              type: 'AKB_SYNC_CHROME_SESSION',
              payload: {
                profileId: '${tab.profileId}',
                chromeProfileFolder: '${chromeFolder}',
                targetUrl: 'https://mail.google.com'
              }
            }, '*');
          };
        }
      })();
    `;

    wc.executeJavaScript(code).catch(() => {});
  }

  public isCurrentGoogleAuthPage(): boolean {
    if (!this.activeTabId) return false;
    const tab = this.tabs.get(this.activeTabId);
    if (!tab) return false;
    const u = (tab.url || '').toLowerCase();
    const t = (tab.title || '').toLowerCase();
    return (
      !!tab.isGoogleSignIn ||
      u.includes('accounts.google.com') ||
      u.includes('/signin/rejected') ||
      u.includes('accounts.youtube.com') ||
      t.includes("couldn't sign you in") ||
      t.includes('sign in - google')
    );
  }

  public initSocialAccounts(accounts: SocialAccount[]) {
    // Lazy initialization: Views are created on-demand when clicked in LeftRail
    // to keep CPU cool, eliminate background noise/squeaks, and preserve system resources.
  }

  public getOrCreateSocialView(account: SocialAccount): SocialViewInstance {
    if (this.socialViews.has(account.id)) {
      const existing = this.socialViews.get(account.id)!;
      existing.account = account;
      return existing;
    }

    const session = this.profileManager.getSocialSession(account.id);
    const preloadPath = path.join(__dirname, 'view-preload.js');
    let view: any;

    if (this.useWebContentsView) {
      view = new WebContentsView({
        webPreferences: {
          session,
          preload: preloadPath,
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          webSecurity: true,
          allowRunningInsecureContent: false,
          plugins: true,
          backgroundThrottling: false, // Stays mounted/alive in background for real-time alerts
          autoplayPolicy: 'no-user-gesture-required',
        },
      });
    } else {
      view = new (BrowserView as any)({
        webPreferences: {
          session,
          preload: preloadPath,
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          backgroundThrottling: false,
        },
      });
    }

    const wc = view.webContents;
    this.applyUserAgentForUrl(wc, account.url || '');

    // Default to audio muted in background so unvisited/background tabs never squeak or loop audio
    try {
      wc.setAudioMuted(true);
    } catch (e) {}

    const svInstance: SocialViewInstance = {
      account,
      view,
      unreadCount: account.unreadCount || 0,
      title: account.name,
      isLoaded: false,
    };

    this.socialViews.set(account.id, svInstance);

    // Inject cosmetic ad filter on dom-ready
    wc.on('dom-ready', () => {
      globalAdBlocker.injectCosmeticFilter(wc, `social-${account.id}`);
    });

    // Parse unread indicators from page title e.g. "(2) WhatsApp", "(1) Messenger"
    wc.on('page-title-updated', (_: any, title: string) => {
      svInstance.title = title || svInstance.account.name;
      const match = title.match(/\((\d+)\)/);
      let unread = 0;
      if (match) {
        unread = parseInt(match[1], 10);
      } else if (title.includes('•') || title.includes('*')) {
        unread = 1;
      }

      if (svInstance.unreadCount !== unread) {
        svInstance.unreadCount = unread;
        svInstance.account.unreadCount = unread;
        this.store.updateSocialAccount(svInstance.account.id, { unreadCount: unread });
        if (this.window && !this.window.isDestroyed()) {
          this.window.webContents.send('social-unread-updated', {
            accountId: svInstance.account.id,
            unreadCount: unread,
            title,
          });
        }
      }
    });

    // Attach WebContents event handlers for offline fallback, WebAuthn/Passkey, and navigation
    this.attachCommonWebContentsHandlers(wc);

    wc.setWindowOpenHandler((details: { url: string }) => {
      const targetUrl = (details.url || '').trim();
      const lowerUrl = targetUrl.toLowerCase();

      // If details.url is about:blank or empty (used by Gmail/Canva JS window.open() before setting location.href), allow it
      const isBlankOrEmpty = !targetUrl || lowerUrl === 'about:blank' || lowerUrl.startsWith('about:blank');
      if (isBlankOrEmpty) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 520,
            height: 680,
            autoHideMenuBar: true,
            title: 'Sign in - Google Accounts',
            webPreferences: {
              session: wc.session,
              preload: preloadPath,
              nodeIntegration: false,
              contextIsolation: true,
              sandbox: true,
              webSecurity: true,
              allowRunningInsecureContent: false,
              autoplayPolicy: 'no-user-gesture-required',
            },
          },
        };
      }

      const currentUrl = (wc.getURL() || '').toLowerCase();
      const isCurrentGoogle =
        currentUrl.includes('google.com') ||
        currentUrl.includes('about:blank') ||
        !currentUrl;

      // 3rd party OAuth popups (e.g. Canva / Slack / Spotify Google OAuth popup)
      const isExternalOAuthFlow =
        (lowerUrl.includes('/o/oauth2/') || lowerUrl.includes('/gsi/')) && !isCurrentGoogle;

      // If details.url is accounts.google.com, myaccount.google.com, or mail.google.com, immediately call wc.loadURL in active tab
      const isDirectGoogleNav =
        lowerUrl.includes('accounts.google.com') ||
        lowerUrl.includes('myaccount.google.com') ||
        lowerUrl.includes('mail.google.com') ||
        lowerUrl.includes('accounts.youtube.com') ||
        lowerUrl.includes('google.com/signin');

      if (isDirectGoogleNav && !isExternalOAuthFlow) {
        this.applyUserAgentForUrl(wc, targetUrl);
        setImmediate(() => {
          if (!wc.isDestroyed()) {
            this.applyUserAgentForUrl(wc, targetUrl);
            wc.loadURL(targetUrl).catch((err: any) => {
              console.warn('Failed to load Google URL in active tab:', err?.message || err);
            });
          }
        });
        return { action: 'deny' };
      }

      // If details.url is a hosted cloud app from offline fallback, navigate active tab directly
      const isHostedCloudApp =
        lowerUrl.includes('platform.postiz.com') ||
        lowerUrl.includes('appflowy.com') ||
        lowerUrl.includes('nocodb.com') ||
        lowerUrl.includes('aistudio.google.com');

      if (isHostedCloudApp) {
        this.applyUserAgentForUrl(wc, targetUrl);
        setImmediate(() => {
          if (!wc.isDestroyed()) {
            this.applyUserAgentForUrl(wc, targetUrl);
            wc.loadURL(targetUrl).catch((err: any) => {
              console.warn('Failed to load hosted cloud app in active tab:', err?.message || err);
            });
          }
        });
        return { action: 'deny' };
      }

      const isOAuth =
        isExternalOAuthFlow ||
        lowerUrl.includes('/oauth') ||
        lowerUrl.includes('/login') ||
        lowerUrl.includes('/signin') ||
        lowerUrl.includes('/auth') ||
        lowerUrl.includes('passkey');

      if (isOAuth) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 520,
            height: 680,
            autoHideMenuBar: true,
            title: 'Sign in - Google Accounts',
            webPreferences: {
              session: wc.session,
              preload: preloadPath,
              nodeIntegration: false,
              contextIsolation: true,
              sandbox: true,
              webSecurity: true,
              allowRunningInsecureContent: false,
              autoplayPolicy: 'no-user-gesture-required',
            },
          },
        };
      }

      if (this.window && !this.window.isDestroyed()) {
        this.window.webContents.send('open-new-tab-requested', {
          url: targetUrl,
          profileId: 'boatengkojoalfred',
        });
      }
      return { action: 'deny' };
    });

    wc.on('did-create-window', (childWindow: BrowserWindow) => {
      const childWc = childWindow.webContents;
      const initialUrl = childWc.getURL();
      this.applyUserAgentForUrl(childWc, initialUrl);

      // Attach will-navigate / did-navigate listener on child window
      // so the instant it navigates to accounts.google.com, it applies the Mobile Safari User-Agent
      // and completes sign-in inside the same profile partition!
      childWc.on('will-navigate', (_: any, navUrl: string) => {
        this.applyUserAgentForUrl(childWc, navUrl);
      });

      childWc.on('did-navigate', (_: any, navUrl: string) => {
        this.applyUserAgentForUrl(childWc, navUrl);
      });

      childWc.on('did-navigate-in-page', (_: any, navUrl: string) => {
        this.applyUserAgentForUrl(childWc, navUrl);
      });

      childWc.setWindowOpenHandler((childDetails: { url: string }) => {
        const childTargetUrl = (childDetails.url || '').trim();
        const childLower = childTargetUrl.toLowerCase();
        if (
          childLower.includes('accounts.google.com') ||
          childLower.includes('myaccount.google.com') ||
          childLower.includes('mail.google.com') ||
          childLower.includes('google.com')
        ) {
          this.applyUserAgentForUrl(childWc, childTargetUrl);
          setImmediate(() => {
            if (!childWc.isDestroyed()) {
              this.applyUserAgentForUrl(childWc, childTargetUrl);
              childWc.loadURL(childTargetUrl).catch(() => {});
            }
          });
          return { action: 'deny' };
        }
        if (!childTargetUrl || childLower === 'about:blank' || childLower.startsWith('about:blank')) {
          return { action: 'allow' };
        }
        return { action: 'allow' };
      });

      this.attachCommonWebContentsHandlers(childWc);
    });

    wc.on('context-menu', (_: any, params: any) => {
      if (this.window.isDestroyed()) return;
      const menu = new Menu();
      if (params.linkURL) {
        menu.append(
          new MenuItem({
            label: 'Open Link in Studio Tab',
            click: () => {
              this.window.webContents.send('open-new-tab-requested', {
                url: params.linkURL,
                profileId: 'boatengkojoalfred',
              });
            },
          })
        );
        menu.append(
          new MenuItem({
            label: 'Copy Link Address',
            click: () => clipboard.writeText(params.linkURL),
          })
        );
        menu.append(new MenuItem({ type: 'separator' }));
      }
      menu.append(
        new MenuItem({
          label: 'Back',
          enabled: wc.canGoBack(),
          click: () => wc.goBack(),
        })
      );
      menu.append(
        new MenuItem({
          label: 'Forward',
          enabled: wc.canGoForward(),
          click: () => wc.goForward(),
        })
      );
      menu.append(
        new MenuItem({
          label: 'Reload',
          click: () => wc.reload(),
        })
      );
      menu.append(new MenuItem({ type: 'separator' }));
      menu.append(
        new MenuItem({
          label: 'Inspect Element',
          click: () => wc.inspectElement(params.x, params.y),
        })
      );
      menu.popup();
    });

    // Start loading account URL
    if (account.url) {
      wc.loadURL(account.url).then(() => {
        svInstance.isLoaded = true;
      }).catch((err: any) => {
        console.warn(`Social view load catch for ${account.name}:`, err?.message || err);
      });
    }

    return svInstance;
  }

  public activateSocialAccount(accountId: string) {
    if (this.isLocked) return;

    const sv = this.socialViews.get(accountId);
    if (!sv) {
      const accounts = this.store.getSocialAccounts();
      const target = accounts.find((a) => a.id === accountId);
      if (target) {
        this.getOrCreateSocialView(target);
      } else {
        return;
      }
    }

    this.isHomeDashboard = false;
    this.activeTabId = null;
    this.activeSocialAccountId = accountId;

    this.updateViewBounds();

    if (this.window && !this.window.isDestroyed()) {
      this.window.webContents.send('active-social-account-changed', accountId);
      this.window.webContents.send('active-tab-changed', null);
    }
  }

  public getActiveSocialAccountId(): string | null {
    return this.activeSocialAccountId;
  }

  public deleteSocialView(accountId: string) {
    const sv = this.socialViews.get(accountId);
    if (sv) {
      this.removeViewFromWindow(sv.view);
      try {
        if (sv.view.webContents && !sv.view.webContents.isDestroyed()) {
          sv.view.webContents.stop();
          sv.view.webContents.removeAllListeners();
          if (typeof sv.view.webContents.destroy === 'function') {
            sv.view.webContents.destroy();
          }
        }
      } catch (e) {}
      this.socialViews.delete(accountId);
    }
    if (this.activeSocialAccountId === accountId) {
      this.showHomeDashboard();
    }
  }

  public createTab(profileId: string, url: string = 'https://www.google.com'): TabInstance {
    const tabId = 'tab_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
    const session = this.profileManager.getSession(profileId);
    const preloadPath = path.join(__dirname, 'view-preload.js');

    let view: any;

    if (this.useWebContentsView) {
      view = new WebContentsView({
        webPreferences: {
          session,
          preload: preloadPath,
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          webSecurity: true,
          allowRunningInsecureContent: false,
          plugins: true,
          backgroundThrottling: false,
          autoplayPolicy: 'no-user-gesture-required',
        },
      });
    } else {
      view = new (BrowserView as any)({
        webPreferences: {
          session,
          preload: preloadPath,
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          backgroundThrottling: false,
        },
      });
    }

    const wc = view.webContents;
    this.applyUserAgentForUrl(wc, url);

    // Default to audio muted until activated and visible
    try {
      wc.setAudioMuted(true);
    } catch (e) {}

    const tabInstance: TabInstance = {
      id: tabId,
      profileId,
      url,
      title: 'New Tab',
      favicon: '',
      isLoading: true,
      canGoBack: false,
      canGoForward: false,
      view,
    };

    this.tabs.set(tabId, tabInstance);

    const updateGoogleSignInFlag = () => {
      const prev = tabInstance.isGoogleSignIn;
      const u = (tabInstance.url || '').toLowerCase();
      const t = (tabInstance.title || '').toLowerCase();
      tabInstance.isGoogleSignIn =
        u.includes('accounts.google.com') ||
        u.includes('/signin/rejected') ||
        u.includes('accounts.youtube.com') ||
        t.includes("couldn't sign you in") ||
        t.includes('sign in - google');
      if (prev !== tabInstance.isGoogleSignIn && this.activeTabId === tabInstance.id) {
        this.updateViewBounds();
      }
      if (tabInstance.isGoogleSignIn) {
        this.injectGoogleSignInOverlay(tabInstance);
      }
    };

    // Inject cosmetic ad blocker on DOM ready & Google sync overlay if on rejected/auth page
    wc.on('dom-ready', () => {
      globalAdBlocker.injectCosmeticFilter(wc, tabInstance.profileId);
      if (tabInstance.isGoogleSignIn) {
        this.injectGoogleSignInOverlay(tabInstance);
      }
    });

    // Event listeners with change guards to prevent IPC floods & renderer freeze
    wc.on('did-start-loading', () => {
      tabInstance.isLoading = true;
      updateGoogleSignInFlag();
      this.emitTabUpdate(tabInstance);
    });

    wc.on('did-stop-loading', () => {
      tabInstance.isLoading = false;
      tabInstance.canGoBack = wc.canGoBack();
      tabInstance.canGoForward = wc.canGoForward();
      updateGoogleSignInFlag();
      if (tabInstance.isGoogleSignIn) {
        this.injectGoogleSignInOverlay(tabInstance);
      }
      this.emitTabUpdate(tabInstance);
    });

    wc.on('page-title-updated', (_: any, title: string) => {
      tabInstance.title = title || 'Untitled';
      updateGoogleSignInFlag();
      this.emitTabUpdate(tabInstance);
    });

    wc.on('page-favicon-updated', (_: any, favicons: string[]) => {
      if (favicons && favicons.length > 0) {
        tabInstance.favicon = favicons[0];
        this.emitTabUpdate(tabInstance);
      }
    });

    wc.on('did-navigate', (_: any, newUrl: string) => {
      if (newUrl.includes('akb-offline-')) {
        const match = newUrl.match(/akb-offline-([a-zA-Z0-9_-]+)\.html/);
        const slug = match ? match[1] : tabInstance.fallbackSlug || 'app';
        tabInstance.url = tabInstance.originalUrl || `akb://offline/${slug}`;
      } else {
        tabInstance.url = newUrl;
        tabInstance.originalUrl = undefined;
        tabInstance.fallbackSlug = undefined;
      }
      tabInstance.canGoBack = wc.canGoBack();
      tabInstance.canGoForward = wc.canGoForward();
      updateGoogleSignInFlag();
      this.emitTabUpdate(tabInstance);
    });

    wc.on('did-navigate-in-page', (_: any, newUrl: string) => {
      if (newUrl.includes('akb-offline-')) {
        const match = newUrl.match(/akb-offline-([a-zA-Z0-9_-]+)\.html/);
        const slug = match ? match[1] : tabInstance.fallbackSlug || 'app';
        tabInstance.url = tabInstance.originalUrl || `akb://offline/${slug}`;
      } else {
        tabInstance.url = newUrl;
        tabInstance.originalUrl = undefined;
        tabInstance.fallbackSlug = undefined;
      }
      updateGoogleSignInFlag();
      this.emitTabUpdate(tabInstance);
    });

    // Attach WebContents event handlers for offline fallback, WebAuthn/Passkey, and navigation
    this.attachCommonWebContentsHandlers(wc, tabInstance);

    // Handle new windows: allow Google Passkey / OAuth popups natively, open other windows in AKB Studio tabs
    wc.setWindowOpenHandler((details: { url: string }) => {
      const targetUrl = (details.url || '').trim();
      const lowerUrl = targetUrl.toLowerCase();

      // If details.url is about:blank or empty (used by Gmail/Canva JS window.open() before setting location.href), allow it
      const isBlankOrEmpty = !targetUrl || lowerUrl === 'about:blank' || lowerUrl.startsWith('about:blank');
      if (isBlankOrEmpty) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 520,
            height: 680,
            autoHideMenuBar: true,
            title: 'Sign in - Google Accounts',
            webPreferences: {
              session: wc.session,
              preload: preloadPath,
              nodeIntegration: false,
              contextIsolation: true,
              sandbox: true,
              webSecurity: true,
              allowRunningInsecureContent: false,
              autoplayPolicy: 'no-user-gesture-required',
            },
          },
        };
      }

      const currentUrl = (wc.getURL() || '').toLowerCase();
      const isCurrentGoogle =
        currentUrl.includes('google.com') ||
        currentUrl.includes('about:blank') ||
        !currentUrl;

      // 3rd party OAuth popups (e.g. Canva / Slack / Spotify Google OAuth popup)
      const isExternalOAuthFlow =
        (lowerUrl.includes('/o/oauth2/') || lowerUrl.includes('/gsi/')) && !isCurrentGoogle;

      // If details.url is accounts.google.com, myaccount.google.com, or mail.google.com, immediately call wc.loadURL in active tab
      const isDirectGoogleNav =
        lowerUrl.includes('accounts.google.com') ||
        lowerUrl.includes('myaccount.google.com') ||
        lowerUrl.includes('mail.google.com') ||
        lowerUrl.includes('accounts.youtube.com') ||
        lowerUrl.includes('google.com/signin');

      if (isDirectGoogleNav && !isExternalOAuthFlow) {
        this.applyUserAgentForUrl(wc, targetUrl);
        setImmediate(() => {
          if (!wc.isDestroyed()) {
            this.applyUserAgentForUrl(wc, targetUrl);
            wc.loadURL(targetUrl).catch((err: any) => {
              console.warn('Failed to load Google URL in active tab:', err?.message || err);
            });
          }
        });
        return { action: 'deny' };
      }

      // If details.url is a hosted cloud app from offline fallback, navigate active tab directly
      const isHostedCloudApp =
        lowerUrl.includes('platform.postiz.com') ||
        lowerUrl.includes('appflowy.com') ||
        lowerUrl.includes('nocodb.com') ||
        lowerUrl.includes('aistudio.google.com');

      if (isHostedCloudApp) {
        this.applyUserAgentForUrl(wc, targetUrl);
        setImmediate(() => {
          if (!wc.isDestroyed()) {
            this.applyUserAgentForUrl(wc, targetUrl);
            wc.loadURL(targetUrl).catch((err: any) => {
              console.warn('Failed to load hosted cloud app in active tab:', err?.message || err);
            });
          }
        });
        return { action: 'deny' };
      }

      const isOAuth =
        isExternalOAuthFlow ||
        lowerUrl.includes('/oauth') ||
        lowerUrl.includes('/login') ||
        lowerUrl.includes('/signin') ||
        lowerUrl.includes('/auth') ||
        lowerUrl.includes('passkey');

      if (isOAuth) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 520,
            height: 680,
            autoHideMenuBar: true,
            title: 'Sign in - Google Accounts',
            webPreferences: {
              session: wc.session,
              preload: preloadPath,
              nodeIntegration: false,
              contextIsolation: true,
              sandbox: true,
              webSecurity: true,
              allowRunningInsecureContent: false,
              autoplayPolicy: 'no-user-gesture-required',
            },
          },
        };
      }

      if (this.window && !this.window.isDestroyed()) {
        this.window.webContents.send('open-new-tab-requested', {
          url: targetUrl,
          profileId: tabInstance.profileId,
        });
      }
      return { action: 'deny' };
    });

    wc.on('did-create-window', (childWindow: BrowserWindow) => {
      const childWc = childWindow.webContents;
      const initialUrl = childWc.getURL();
      this.applyUserAgentForUrl(childWc, initialUrl);

      // Attach will-navigate / did-navigate listener on child window
      // so the instant it navigates to accounts.google.com, it applies the Mobile Safari User-Agent
      // and completes sign-in inside the same profile partition!
      childWc.on('will-navigate', (_: any, navUrl: string) => {
        this.applyUserAgentForUrl(childWc, navUrl);
      });

      childWc.on('did-navigate', (_: any, navUrl: string) => {
        this.applyUserAgentForUrl(childWc, navUrl);
      });

      childWc.on('did-navigate-in-page', (_: any, navUrl: string) => {
        this.applyUserAgentForUrl(childWc, navUrl);
      });

      childWc.setWindowOpenHandler((childDetails: { url: string }) => {
        const childTargetUrl = (childDetails.url || '').trim();
        const childLower = childTargetUrl.toLowerCase();
        if (
          childLower.includes('accounts.google.com') ||
          childLower.includes('myaccount.google.com') ||
          childLower.includes('mail.google.com') ||
          childLower.includes('google.com')
        ) {
          this.applyUserAgentForUrl(childWc, childTargetUrl);
          setImmediate(() => {
            if (!childWc.isDestroyed()) {
              this.applyUserAgentForUrl(childWc, childTargetUrl);
              childWc.loadURL(childTargetUrl).catch(() => {});
            }
          });
          return { action: 'deny' };
        }
        if (!childTargetUrl || childLower === 'about:blank' || childLower.startsWith('about:blank')) {
          return { action: 'allow' };
        }
        return { action: 'allow' };
      });

      this.attachCommonWebContentsHandlers(childWc);
    });

    // Right-click context menu
    wc.on('context-menu', (_: any, params: any) => {
      if (this.window.isDestroyed()) return;
      const menu = new Menu();

      if (params.linkURL) {
        menu.append(
          new MenuItem({
            label: 'Open Link in New Tab',
            click: () => {
              this.window.webContents.send('open-new-tab-requested', {
                url: params.linkURL,
                profileId: tabInstance.profileId,
              });
            },
          })
        );
        menu.append(
          new MenuItem({
            label: 'Copy Link Address',
            click: () => clipboard.writeText(params.linkURL),
          })
        );
        menu.append(new MenuItem({ type: 'separator' }));
      }

      if (params.srcURL && (params.mediaType === 'video' || params.mediaType === 'audio' || params.mediaType === 'image')) {
        menu.append(
          new MenuItem({
            label: 'Download Media with AKB Studio',
            click: () => {
              this.window.webContents.send('trigger-download', { url: params.srcURL });
            },
          })
        );
        menu.append(new MenuItem({ type: 'separator' }));
      }

      menu.append(
        new MenuItem({
          label: 'Back',
          enabled: wc.canGoBack(),
          click: () => wc.goBack(),
        })
      );
      menu.append(
        new MenuItem({
          label: 'Forward',
          enabled: wc.canGoForward(),
          click: () => wc.goForward(),
        })
      );
      menu.append(
        new MenuItem({
          label: 'Reload',
          click: () => wc.reload(),
        })
      );
      menu.append(new MenuItem({ type: 'separator' }));
      menu.append(
        new MenuItem({
          label: 'Inspect Element',
          click: () => wc.inspectElement(params.x, params.y),
        })
      );

      menu.popup();
    });

    // Load initial URL safely
    if (url) {
      let targetUrl = url.trim();
      if (!/^https?:\/\//i.test(targetUrl) && !/^about:/i.test(targetUrl)) {
        if (targetUrl.includes('.') && !targetUrl.includes(' ')) {
          targetUrl = 'https://' + targetUrl;
        } else {
          targetUrl = `https://www.google.com/search?q=${encodeURIComponent(targetUrl)}`;
        }
      }
      wc.loadURL(targetUrl).catch((err: any) => {
        console.warn(`Initial URL load catch for ${targetUrl}:`, err?.message || err);
      });
    }

    return tabInstance;
  }

  public isExternalUrl(url?: string | null): boolean {
    if (!url) return false;
    const u = url.trim().toLowerCase();
    return (
      u.startsWith('http://') ||
      u.startsWith('https://') ||
      u.startsWith('file://') ||
      u.startsWith('akb://') ||
      u.startsWith('data:')
    );
  }

  public setOverlayActive(active: boolean) {
    this.isOverlayActive = active;
    if (active || this.isLocked) {
      this.detachAllViews();
    } else {
      this.updateViewBounds();
    }
  }

  public showHomeDashboard() {
    this.isHomeDashboard = true;
    this.activeTabId = null;
    this.activeSocialAccountId = null;
    this.splitRightTabId = null;
    this.detachAllViews();
    if (this.window && !this.window.isDestroyed()) {
      this.window.webContents.send('active-tab-changed', null);
      this.window.webContents.send('active-social-account-changed', null);
    }
  }

  public activateTab(tabId: string) {
    if (this.isLocked) return;

    const tab = this.tabs.get(tabId);
    if (!tab) return;

    this.isHomeDashboard = false;
    this.activeTabId = tabId;
    this.activeSocialAccountId = null;

    this.updateViewBounds();
    this.emitTabUpdate(tab);

    if (this.window && !this.window.isDestroyed()) {
      this.window.webContents.send('active-social-account-changed', null);
    }
  }

  public setSplitScreen(enabled: boolean, rightTabId?: string) {
    this.isSplitScreen = enabled;
    if (enabled && rightTabId) {
      this.splitRightTabId = rightTabId;
    } else if (!enabled) {
      this.splitRightTabId = null;
    }
    this.updateViewBounds();
  }

  public closeTab(tabId: string) {
    const tab = this.tabs.get(tabId);
    if (!tab) return;

    this.removeViewFromWindow(tab.view);

    try {
      if (tab.view.webContents && !tab.view.webContents.isDestroyed()) {
        tab.view.webContents.stop();
        tab.view.webContents.removeAllListeners();
        if (typeof (tab.view.webContents as any).destroy === 'function') {
          (tab.view.webContents as any).destroy();
        } else if (typeof tab.view.webContents.close === 'function') {
          tab.view.webContents.close();
        }
      }
    } catch (err) {
      console.warn('Error destroying tab webContents:', err);
    }

    this.tabs.delete(tabId);
    this.lastEmittedState.delete(tabId);

    if (this.activeTabId === tabId) {
      const remaining = Array.from(this.tabs.keys());
      if (remaining.length > 0) {
        this.activateTab(remaining[remaining.length - 1]);
      } else {
        this.showHomeDashboard();
      }
    } else if (this.splitRightTabId === tabId) {
      this.splitRightTabId = null;
      this.setSplitScreen(false);
    }
  }

  public navigateTab(tabId: string, url: string) {
    const tab = this.tabs.get(tabId);
    if (tab && tab.view && !tab.view.webContents.isDestroyed()) {
      let targetUrl = url.trim();
      if (targetUrl.startsWith('akb://offline/')) {
        const slug = targetUrl.replace('akb://offline/', '').toLowerCase();
        const slugMap: Record<string, string> = {
          postiz: 'http://localhost:3000',
          appflowy: 'http://localhost:8080',
          nocodb: 'http://localhost:8082',
          seedvr2: 'http://localhost:7865',
          voicestudio: 'http://localhost:7860',
          openwhispr: 'http://localhost:8000',
          'open-generative-ai': 'http://localhost:5000',
        };
        targetUrl = slugMap[slug] || tab.originalUrl || targetUrl;
      }
      if (!/^https?:\/\//i.test(targetUrl) && !/^about:/i.test(targetUrl) && !/^file:\/\//i.test(targetUrl)) {
        if (targetUrl.includes('.') && !targetUrl.includes(' ')) {
          targetUrl = 'https://' + targetUrl;
        } else {
          targetUrl = `https://www.google.com/search?q=${encodeURIComponent(targetUrl)}`;
        }
      }
      this.applyUserAgentForUrl(tab.view.webContents, targetUrl);
      tab.view.webContents.loadURL(targetUrl).catch((err: any) => {
        console.warn(`navigateTab loadURL error:`, err?.message || err);
      });
    }
  }

  public goBack(tabId: string) {
    const tab = this.tabs.get(tabId);
    if (tab && tab.view && !tab.view.webContents.isDestroyed() && tab.view.webContents.canGoBack()) {
      tab.view.webContents.goBack();
    }
  }

  public goForward(tabId: string) {
    const tab = this.tabs.get(tabId);
    if (tab && tab.view && !tab.view.webContents.isDestroyed() && tab.view.webContents.canGoForward()) {
      tab.view.webContents.goForward();
    }
  }

  public reload(tabId: string) {
    const tab = this.tabs.get(tabId);
    if (tab && tab.view && !tab.view.webContents.isDestroyed()) {
      if (tab.originalUrl) {
        this.navigateTab(tabId, tab.originalUrl);
      } else {
        tab.view.webContents.reload();
      }
    }
  }

  public getActiveTab(): TabInstance | null {
    if (this.isHomeDashboard || !this.activeTabId) return null;
    return this.tabs.get(this.activeTabId) || null;
  }

  public getSessionForUrlOrActive(targetUrl?: string): Electron.Session {
    if (this.activeTabId) {
      const tab = this.tabs.get(this.activeTabId);
      if (tab && tab.view && !tab.view.webContents.isDestroyed()) {
        return tab.view.webContents.session;
      }
    }
    if (this.activeSocialAccountId) {
      const sv = this.socialViews.get(this.activeSocialAccountId);
      if (sv && sv.view && !sv.view.webContents.isDestroyed()) {
        return sv.view.webContents.session;
      }
    }
    if (targetUrl) {
      try {
        const lowerUrl = targetUrl.toLowerCase();
        let targetPlatform: string | null = null;
        if (lowerUrl.includes('tiktok.com')) targetPlatform = 'tiktok';
        else if (lowerUrl.includes('instagram.com')) targetPlatform = 'instagram';
        else if (lowerUrl.includes('facebook.com') || lowerUrl.includes('fb.watch')) targetPlatform = 'facebook';
        else if (lowerUrl.includes('x.com') || lowerUrl.includes('twitter.com')) targetPlatform = 'x';
        else if (lowerUrl.includes('snapchat.com')) targetPlatform = 'snapchat';
        else if (lowerUrl.includes('telegram.org') || lowerUrl.includes('t.me')) targetPlatform = 'telegram';

        if (targetPlatform) {
          const socialAcc = this.store.getSocialAccounts().find((a) => a.platformId === targetPlatform);
          if (socialAcc) {
            return this.profileManager.getSocialSession(socialAcc.id);
          }
        }

        const targetHost = new URL(targetUrl).hostname.toLowerCase();
        for (const tab of this.tabs.values()) {
          if (tab.url) {
            const tabHost = new URL(tab.url).hostname.toLowerCase();
            if (targetHost.includes(tabHost) || tabHost.includes(targetHost)) {
              return tab.view.webContents.session;
            }
          }
        }
        for (const sv of this.socialViews.values()) {
          if (sv.account?.url) {
            const svHost = new URL(sv.account.url).hostname.toLowerCase();
            if (targetHost.includes(svHost) || svHost.includes(targetHost)) {
              return sv.view.webContents.session;
            }
          }
        }
      } catch {}
    }
    const settings = this.store.getSettings();
    return this.profileManager.getSession(settings.activeProfileId || 'boatengkojoalfred');
  }

  private attachCommonWebContentsHandlers(wc: any, tabInstance?: TabInstance) {
    // 1. Intercept internal navigation actions and dynamically update User-Agent for Google Sign-in vs desktop web
    wc.on('will-navigate', (event: any, navUrl: string) => {
      this.applyUserAgentForUrl(wc, navUrl);
      if (navUrl.startsWith('akb-action://open-settings')) {
        event.preventDefault();
        this.showHomeDashboard();
        if (this.window && !this.window.isDestroyed()) {
          this.window.webContents.send('open-settings-requested');
        }
        return;
      }
      if (navUrl.startsWith('akb-action://open-dictation')) {
        event.preventDefault();
        this.showHomeDashboard();
        if (this.window && !this.window.isDestroyed()) {
          this.window.webContents.send('open-dictation-requested');
        }
        return;
      }
      if (navUrl.startsWith('akb-action://navigate?url=')) {
        event.preventDefault();
        const target = decodeURIComponent(navUrl.substring('akb-action://navigate?url='.length));
        if (target.startsWith('akb-action://open-settings')) {
          this.showHomeDashboard();
          if (this.window && !this.window.isDestroyed()) {
            this.window.webContents.send('open-settings-requested');
          }
          return;
        }
        if (target.startsWith('akb-action://open-dictation')) {
          this.showHomeDashboard();
          if (this.window && !this.window.isDestroyed()) {
            this.window.webContents.send('open-dictation-requested');
          }
          return;
        }
        if (tabInstance) {
          this.navigateTab(tabInstance.id, target);
        } else {
          this.applyUserAgentForUrl(wc, target);
          wc.loadURL(target).catch(() => {});
        }
        return;
      }
    });

    wc.on('will-redirect', (_: any, redirectUrl: string) => {
      this.applyUserAgentForUrl(wc, redirectUrl);
    });

    wc.on('did-navigate', (_: any, newUrl: string) => {
      this.applyUserAgentForUrl(wc, newUrl);
    });

    wc.on('did-navigate-in-page', (_: any, newUrl: string) => {
      this.applyUserAgentForUrl(wc, newUrl);
    });

    // 2. did-fail-load: Render clean emerald-dark fallback on localhost / offline local app ports
    wc.on(
      'did-fail-load',
      (event: any, errorCode: number, errorDescription: string, validatedURL: string, isMainFrame: boolean = true) => {
        if (isMainFrame === false) return;
        if (errorCode === -3) return; // ERR_ABORTED
        if (!validatedURL || validatedURL.startsWith('data:')) return;

        const isLocal =
          validatedURL.includes('localhost') ||
          validatedURL.includes('127.0.0.1') ||
          validatedURL.includes('0.0.0.0') ||
          /:3000|:8000|:8080|:8082|:7860|:7865|:5000/.test(validatedURL);

        if (isLocal) {
          const appMeta = this.getAppMetaForUrl(validatedURL);
          const fallbackHtml = this.getEmeraldFallbackHtml(validatedURL, appMeta);
          const tempFile = path.join(app.getPath('temp'), `akb-offline-${appMeta.slug}.html`);
          try {
            fs.writeFileSync(tempFile, fallbackHtml, 'utf8');
            const fileUrl = pathToFileURL(tempFile).toString();
            if (tabInstance) {
              tabInstance.originalUrl = validatedURL;
              tabInstance.fallbackSlug = appMeta.slug;
              tabInstance.url = validatedURL;
              tabInstance.title = `${appMeta.name} Offline`;
            }
            wc.loadURL(fileUrl).catch((err: any) => {
              console.warn('Failed to load fallback file URL:', err);
            });
          } catch (err) {
            console.warn('Failed to write offline fallback file:', err);
          }
          if (tabInstance) {
            tabInstance.isLoading = false;
            this.emitTabUpdate(tabInstance);
          }
        }
      }
    );

    // 3. WebAuthentication / Passkey caBLE v2 Bluetooth device handler
    wc.on('select-bluetooth-device', (event: any, deviceList: any[], callback: any) => {
      event.preventDefault();
      if (deviceList && deviceList.length > 0) {
        callback(deviceList[0].deviceId);
      } else {
        callback('');
      }
    });
  }

  public getAppMetaForUrl(failedUrl: string): {
    slug: string;
    name: string;
    category: string;
    description: string;
    hostedUrl: string;
    isDictation?: boolean;
  } {
    let port = '';
    try {
      const parsed = new URL(failedUrl);
      port = parsed.port || '';
    } catch {
      const match = failedUrl.match(/:(\d+)/);
      if (match) port = match[1];
    }

    const appsMap: Record<
      string,
      {
        slug: string;
        name: string;
        category: string;
        description: string;
        hostedUrl: string;
        isDictation?: boolean;
      }
    > = {
      '3000': {
        slug: 'postiz',
        name: 'Postiz',
        category: 'AI Social Scheduler',
        description:
          'Open-source social media management and autonomous scheduling tool for Instagram, TikTok & YouTube.',
        hostedUrl: 'https://platform.postiz.com',
      },
      '8000': {
        slug: 'openwhispr',
        name: 'OpenWhispr',
        category: 'Voice Dictation AI',
        description:
          'Local AI speech-to-text dictation model for rapid scriptwriting, shoot notes, and prompt drafting.',
        hostedUrl: 'akb-action://open-dictation',
        isDictation: true,
      },
      '8080': {
        slug: 'appflowy',
        name: 'AppFlowy',
        category: 'Docs & Wikis',
        description:
          'Privacy-first, open-source Notion alternative for production wikis, shoot briefs, and project timelines.',
        hostedUrl: 'https://appflowy.com',
      },
      '8082': {
        slug: 'nocodb',
        name: 'NocoDB',
        category: 'Client & Shoot Tracker',
        description:
          'Airtable alternative turning any database into an interactive smart spreadsheet for creative shoots & invoices.',
        hostedUrl: 'https://app.nocodb.com',
      },
      '7860': {
        slug: 'voicestudio',
        name: 'VoiceStudio',
        category: 'Audio & Voice Synthesis',
        description:
          'Open-source audio and AI voice generator for video voiceovers, character voices, and podcasts.',
        hostedUrl: 'https://aistudio.google.com',
      },
      '7865': {
        slug: 'seedvr2',
        name: 'SeedVR2',
        category: 'Video & Photo Upscaler',
        description:
          'High-resolution AI upscaler and enhancer for 4K video frames, client headshots, and archival assets.',
        hostedUrl: 'https://aistudio.google.com',
      },
      '5000': {
        slug: 'open-generative-ai',
        name: 'Open-Generative-AI',
        category: 'Local Generative Studio',
        description:
          'Unified gateway for local LLM text generation and visual diffusion models directly on your hardware.',
        hostedUrl: 'https://aistudio.google.com',
      },
    };

    if (appsMap[port]) {
      return appsMap[port];
    }

    const lower = failedUrl.toLowerCase();
    if (lower.includes('postiz')) return appsMap['3000'];
    if (lower.includes('whispr')) return appsMap['8000'];
    if (lower.includes('appflowy')) return appsMap['8080'];
    if (lower.includes('nocodb')) return appsMap['8082'];
    if (lower.includes('voicestudio')) return appsMap['7860'];
    if (lower.includes('seedvr2') || lower.includes('seedvr')) return appsMap['7865'];
    if (lower.includes('generative')) return appsMap['5000'];

    return {
      slug: port ? `service-${port}` : 'local-app',
      name: 'Local Studio App',
      category: 'Local Service',
      description: 'Self-hosted service integrated into AKB Studio OS.',
      hostedUrl: 'https://aistudio.google.com',
    };
  }

  private getEmeraldFallbackHtml(
    failedUrl: string,
    app?: {
      slug: string;
      name: string;
      category: string;
      description: string;
      hostedUrl: string;
      isDictation?: boolean;
    }
  ): string {
    const meta = app || this.getAppMetaForUrl(failedUrl);
    let port = '';
    try {
      const parsed = new URL(failedUrl);
      port = parsed.port || '';
    } catch {
      const match = failedUrl.match(/:(\d+)/);
      if (match) port = match[1];
    }

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${meta.name} Offline - AKB Studio OS</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: radial-gradient(circle at 50% 20%, #0d2723 0%, #061311 100%);
      color: #e2e8f0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      user-select: none;
    }
    .card {
      background: rgba(13, 34, 30, 0.9);
      border: 1px solid rgba(16, 185, 129, 0.25);
      border-radius: 28px;
      max-width: 580px;
      width: 100%;
      padding: 44px 40px;
      text-align: center;
      box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.7), 0 0 40px -10px rgba(16, 185, 129, 0.15);
      backdrop-filter: blur(20px);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      background: rgba(244, 63, 94, 0.12);
      color: #fb7185;
      border: 1px solid rgba(244, 63, 94, 0.25);
      margin-bottom: 22px;
    }
    .badge-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #f43f5e;
      box-shadow: 0 0 8px #f43f5e;
    }
    h1 {
      font-size: 24px;
      font-weight: 800;
      color: #ffffff;
      margin-bottom: 8px;
      letter-spacing: -0.02em;
    }
    .category {
      font-size: 12px;
      font-weight: 600;
      color: #10b981;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 14px;
    }
    p.desc {
      font-size: 13px;
      color: #94a3b8;
      line-height: 1.6;
      margin-bottom: 20px;
    }
    .info-box {
      background: rgba(6, 19, 17, 0.7);
      border: 1px solid rgba(16, 185, 129, 0.15);
      border-radius: 16px;
      padding: 14px 18px;
      font-size: 12px;
      color: #cbd5e1;
      margin-bottom: 28px;
      text-align: left;
    }
    .info-box code {
      font-family: ui-monospace, Menlo, Monaco, monospace;
      color: #34d399;
      background: rgba(16, 185, 129, 0.1);
      padding: 2px 6px;
      border-radius: 6px;
      font-size: 11px;
    }
    .actions {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      width: 100%;
      padding: 13px 20px;
      border-radius: 14px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.18s ease;
      text-decoration: none;
      border: none;
      outline: none;
    }
    .btn-primary {
      background: #10b981;
      color: #ffffff;
      box-shadow: 0 4px 14px rgba(16, 185, 129, 0.35);
    }
    .btn-primary:hover {
      background: #059669;
      transform: translateY(-1px);
      box-shadow: 0 6px 20px rgba(16, 185, 129, 0.45);
    }
    .btn-secondary {
      background: rgba(30, 41, 59, 0.7);
      color: #e2e8f0;
      border: 1px solid rgba(148, 163, 184, 0.2);
    }
    .btn-secondary:hover {
      background: rgba(51, 65, 85, 0.8);
      border-color: rgba(16, 185, 129, 0.4);
      color: #ffffff;
    }
    .btn-ghost {
      background: transparent;
      color: #94a3b8;
      border: 1px solid rgba(148, 163, 184, 0.15);
    }
    .btn-ghost:hover {
      background: rgba(255, 255, 255, 0.04);
      color: #ffffff;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">
      <div class="badge-dot"></div>
      <span>Port :${port || 'Local'} Offline</span>
    </div>
    <h1>${meta.name} Local Server Offline</h1>
    <div class="category">${meta.category}</div>
    <p class="desc">${meta.description}</p>

    <div class="info-box">
      Server not responding at <code>${failedUrl}</code>. If this open-source tool isn't running on your local machine, you can open the official hosted cloud version, update the port in Studio Settings, or retry.
    </div>

    <div class="actions">
      ${
        meta.isDictation
          ? `<button type="button" class="btn btn-primary" onclick="navTo('akb-action://open-dictation')">🎙️ Open Built-in Voice Dictation</button>`
          : `<button type="button" class="btn btn-primary" onclick="navTo('${meta.hostedUrl}')">🌐 Open Hosted Cloud App (${meta.name})</button>`
      }
      <button type="button" class="btn btn-secondary" onclick="navTo('akb-action://open-settings')">⚙️ Studio Settings (Configure Port / URL)</button>
      <button type="button" class="btn btn-ghost" onclick="navTo('${encodeURI(failedUrl)}')">🔄 Retry Local Connection</button>
    </div>
  </div>

  <script>
    function navTo(targetUrl) {
      if (!targetUrl) return;
      try {
        window.location.href = targetUrl;
      } catch (err) {}
      setTimeout(function() {
        try {
          window.location.href = 'akb-action://navigate?url=' + encodeURIComponent(targetUrl);
        } catch (e) {}
      }, 50);
    }
  </script>
</body>
</html>`;
  }

  public getActiveSession(): Electron.Session | null {
    return this.getSessionForUrlOrActive();
  }

  public getAllTabs(): TabInfo[] {
    return Array.from(this.tabs.values()).map((t) => ({
      id: t.id,
      profileId: t.profileId,
      url: t.url,
      title: t.title,
      favicon: t.favicon,
      canGoBack: t.canGoBack,
      canGoForward: t.canGoForward,
      isLoading: t.isLoading,
      isGoogleSignIn: t.isGoogleSignIn,
    }));
  }

  private updateViewBounds() {
    if (this.isUpdatingBounds) return;
    if (this.window.isDestroyed()) return;

    this.isUpdatingBounds = true;
    try {
      if (this.isLocked || this.isHomeDashboard || (!this.activeTabId && !this.activeSocialAccountId) || this.isOverlayActive) {
        this.detachAllViews();
        return;
      }

      const [winWidth, winHeight] = this.window.getContentSize();
      let topBarHeight = this.isBookmarksBarVisible ? 114 : 78;

      // Temporarily shift WebContentsView down (+210px) when Ad & Tracker Shield popover is open
      // so the popover is never clipped or blocked by the web page
      if (this.isShieldPopoverOpen) {
        topBarHeight += 210;
      }

      const leftRailWidth = this.bounds.x || 68;
      const rightDrawerWidth = this.isDrawerOpen ? this.drawerWidth : 0;
      const availableWidth = Math.max(300, winWidth - leftRailWidth - rightDrawerWidth);
      const availableHeight = Math.max(200, winHeight - topBarHeight);

      // Handle active social account view
      if (this.activeSocialAccountId) {
        const sv = this.socialViews.get(this.activeSocialAccountId);
        if (sv) {
          this.detachAllViewsExcept(`social-${this.activeSocialAccountId}`);
          this.attachViewToWindow(sv.view);
          this.setViewBounds(sv.view, {
            x: leftRailWidth,
            y: topBarHeight,
            width: availableWidth,
            height: availableHeight,
          });
          return;
        }
      }

      // Handle active browser tab view
      const activeTab = this.activeTabId ? this.tabs.get(this.activeTabId) : null;
      if (!activeTab || !this.isExternalUrl(activeTab.url)) {
        this.detachAllViews();
        return;
      }

      if (this.isSplitScreen && this.activeTabId && this.splitRightTabId) {
        const leftTab = this.tabs.get(this.activeTabId);
        const rightTab = this.tabs.get(this.splitRightTabId);

        const isLeftExternal = !!(leftTab && this.isExternalUrl(leftTab.url));
        const isRightExternal = !!(rightTab && this.isExternalUrl(rightTab.url));

        if (!isLeftExternal && !isRightExternal) {
          this.detachAllViews();
          return;
        }

        const halfWidth = Math.floor(availableWidth / 2);

        this.detachAllViewsExcept([
          ...(isLeftExternal ? [`tab-${this.activeTabId}`] : []),
          ...(isRightExternal ? [`tab-${this.splitRightTabId}`] : []),
        ]);

        if (leftTab && isLeftExternal) {
          this.attachViewToWindow(leftTab.view);
          this.setViewBounds(leftTab.view, {
            x: leftRailWidth,
            y: topBarHeight,
            width: isRightExternal ? halfWidth : availableWidth,
            height: availableHeight,
          });
        }

        if (rightTab && isRightExternal) {
          this.attachViewToWindow(rightTab.view);
          this.setViewBounds(rightTab.view, {
            x: leftRailWidth + (isLeftExternal ? halfWidth : 0),
            y: topBarHeight,
            width: isLeftExternal ? availableWidth - halfWidth : availableWidth,
            height: availableHeight,
          });
        }
      } else {
        this.detachAllViewsExcept([`tab-${this.activeTabId}`]);
        this.attachViewToWindow(activeTab.view);
        this.setViewBounds(activeTab.view, {
          x: leftRailWidth,
          y: topBarHeight,
          width: availableWidth,
          height: availableHeight,
        });
      }
    } finally {
      this.isUpdatingBounds = false;
      this.updateAudioMuteStates();
    }
  }

  public updateAudioMuteStates() {
    const isBackground =
      this.isLocked ||
      this.isHomeDashboard ||
      this.isOverlayActive ||
      (!this.activeTabId && !this.activeSocialAccountId);

    // Mute background social views, unmute only active visible social view
    for (const [id, sv] of this.socialViews.entries()) {
      if (sv.view && sv.view.webContents && !sv.view.webContents.isDestroyed()) {
        const isVisible = !isBackground && this.activeSocialAccountId === id;
        try {
          sv.view.webContents.setAudioMuted(!isVisible);
        } catch (e) {}
      }
    }

    // Mute background tabs, unmute only active visible tab(s)
    for (const [id, tab] of this.tabs.entries()) {
      if (tab.view && tab.view.webContents && !tab.view.webContents.isDestroyed()) {
        const isVisible =
          !isBackground &&
          (this.activeTabId === id || (this.isSplitScreen && this.splitRightTabId === id));
        try {
          tab.view.webContents.setAudioMuted(!isVisible);
        } catch (e) {}
      }
    }
  }

  private attachViewToWindow(view: any) {
    if (!view || this.isLocked) return;
    if (this.useWebContentsView) {
      const cv = (this.window as any).contentView;
      if (cv) {
        try {
          const children = cv.children || [];
          if (!children.includes(view)) {
            cv.addChildView(view);
          }
        } catch (e) {
          try {
            cv.addChildView(view);
          } catch (err) {}
        }
      }
      try {
        if (typeof view.setVisible === 'function') {
          view.setVisible(true);
        }
      } catch (e) {}
    } else {
      try {
        (this.window as any).addBrowserView(view);
      } catch (e) {}
    }
  }

  private removeViewFromWindow(view: any) {
    if (!view) return;

    // Immediately hide view and zero out bounds so it never blocks clicks
    try {
      if (typeof view.setVisible === 'function') {
        view.setVisible(false);
      }
      if (typeof view.setBounds === 'function') {
        view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
      }
    } catch (e) {}

    if (this.useWebContentsView) {
      const cv = (this.window as any).contentView;
      if (cv) {
        try {
          cv.removeChildView(view);
        } catch (e) {}
      }
    } else {
      try {
        (this.window as any).removeBrowserView(view);
      } catch (e) {}
    }
  }

  public detachAllViews() {
    for (const tab of this.tabs.values()) {
      this.removeViewFromWindow(tab.view);
    }
    for (const sv of this.socialViews.values()) {
      this.removeViewFromWindow(sv.view);
    }

    // Guarantee that NO WebContentsView remains attached to mainWindow.contentView
    if (this.window && !this.window.isDestroyed()) {
      if (this.useWebContentsView) {
        const cv = (this.window as any).contentView;
        if (cv && Array.isArray(cv.children)) {
          const children = [...cv.children];
          for (const child of children) {
            try {
              if (typeof child.setVisible === 'function') child.setVisible(false);
              if (typeof child.setBounds === 'function') child.setBounds({ x: 0, y: 0, width: 0, height: 0 });
              cv.removeChildView(child);
            } catch (e) {}
          }
        }
      } else {
        try {
          const views = (this.window as any).getBrowserViews?.() || [];
          for (const v of views) {
            try {
              (this.window as any).removeBrowserView(v);
            } catch (e) {}
          }
        } catch (e) {}
      }
    }

    this.updateAudioMuteStates();
  }

  private detachAllViewsExcept(keep: string | string[]) {
    const keepList = Array.isArray(keep) ? keep : [keep];
    for (const [id, tab] of this.tabs.entries()) {
      if (!keepList.includes(`tab-${id}`)) {
        this.removeViewFromWindow(tab.view);
      }
    }
    for (const [id, sv] of this.socialViews.entries()) {
      if (!keepList.includes(`social-${id}`)) {
        this.removeViewFromWindow(sv.view);
      }
    }
  }

  private setViewBounds(view: any, rect: ViewBounds) {
    if (!view || this.isLocked) return;
    try {
      if (typeof view.setVisible === 'function') {
        view.setVisible(true);
      }
      view.setBounds(rect);
    } catch (e) {
      console.warn('Error setting view bounds:', e);
    }
  }

  private emitTabUpdate(tab: TabInstance) {
    if (this.window.isDestroyed()) return;

    const info: TabInfo = {
      id: tab.id,
      profileId: tab.profileId,
      url: tab.url,
      title: tab.title,
      favicon: tab.favicon,
      canGoBack: tab.canGoBack,
      canGoForward: tab.canGoForward,
      isLoading: tab.isLoading,
      isGoogleSignIn: tab.isGoogleSignIn,
    };

    // Prevent redundant IPC floods if state hasn't changed
    const signature = `${info.title}|${info.url}|${info.isLoading}|${info.canGoBack}|${info.canGoForward}|${info.favicon}|${info.isGoogleSignIn}`;
    if (this.lastEmittedState.get(tab.id) === signature) {
      return;
    }
    this.lastEmittedState.set(tab.id, signature);

    this.window.webContents.send('tab-updated', info);
  }
}
