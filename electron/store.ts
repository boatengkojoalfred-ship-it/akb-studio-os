import { app } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { Profile, AppSettings, SocialAccount, SocialPlatformId, Bookmark } from './types';

export class AppStore {
  private userDataPath: string;
  private partitionsDir: string;
  private avatarsDir: string;
  private settingsFile: string;
  private profilesFile: string;
  private socialAccountsFile: string;
  private bookmarksFile: string;
  private storeFile: string;

  constructor() {
    this.userDataPath = app.getPath('userData');
    this.partitionsDir = path.join(this.userDataPath, 'Partitions');
    this.avatarsDir = path.join(this.userDataPath, 'avatars');
    this.settingsFile = path.join(this.userDataPath, 'settings.json');
    this.profilesFile = path.join(this.userDataPath, 'profiles.json');
    this.socialAccountsFile = path.join(this.userDataPath, 'social-accounts.json');
    this.bookmarksFile = path.join(this.userDataPath, 'bookmarks.json');
    this.storeFile = path.join(this.userDataPath, 'store.json');

    this.ensureDirectories();
  }

  private syncConsolidatedStore() {
    try {
      let accounts: SocialAccount[] = [];
      let profiles: Profile[] = [];
      let settings: any = {};
      let bookmarks: Bookmark[] = [];

      if (fs.existsSync(this.socialAccountsFile)) {
        try {
          accounts = JSON.parse(fs.readFileSync(this.socialAccountsFile, 'utf-8'));
        } catch {}
      }
      if (fs.existsSync(this.profilesFile)) {
        try {
          profiles = JSON.parse(fs.readFileSync(this.profilesFile, 'utf-8'));
        } catch {}
      }
      if (fs.existsSync(this.settingsFile)) {
        try {
          settings = JSON.parse(fs.readFileSync(this.settingsFile, 'utf-8'));
        } catch {}
      }
      if (fs.existsSync(this.bookmarksFile)) {
        try {
          bookmarks = JSON.parse(fs.readFileSync(this.bookmarksFile, 'utf-8'));
        } catch {}
      }

      const consolidated = {
        socialAccounts: accounts,
        profiles,
        settings,
        bookmarks,
        updatedAt: Date.now(),
      };
      fs.writeFileSync(this.storeFile, JSON.stringify(consolidated, null, 2), 'utf-8');
    } catch (e) {
      console.warn('syncConsolidatedStore notice:', e);
    }
  }

  private ensureDirectories() {
    if (!fs.existsSync(this.userDataPath)) {
      fs.mkdirSync(this.userDataPath, { recursive: true });
    }
    if (!fs.existsSync(this.partitionsDir)) {
      fs.mkdirSync(this.partitionsDir, { recursive: true });
    }
    if (!fs.existsSync(this.avatarsDir)) {
      fs.mkdirSync(this.avatarsDir, { recursive: true });
    }
  }

  public getAvatarsDir(): string {
    return this.avatarsDir;
  }

  public getPartitionsDir(): string {
    return this.partitionsDir;
  }

  public getInitialSocialAccounts(): SocialAccount[] {
    const now = Date.now();
    return [
      // WhatsApp Accounts
      {
        id: 'wa-glow',
        platformId: 'whatsapp',
        name: 'Glow number',
        url: 'https://web.whatsapp.com',
        unreadCount: 0,
        isFavorite: true,
        createdAt: now - 10000,
      },
      {
        id: 'wa-0257040067',
        platformId: 'whatsapp',
        name: '0257040067',
        url: 'https://web.whatsapp.com',
        unreadCount: 0,
        createdAt: now - 9000,
      },
      {
        id: 'wa-0598784515',
        platformId: 'whatsapp',
        name: '0598784515',
        url: 'https://web.whatsapp.com',
        unreadCount: 0,
        createdAt: now - 8000,
      },
      {
        id: 'wa-447877256249',
        platformId: 'whatsapp',
        name: '+447877256249',
        url: 'https://web.whatsapp.com',
        unreadCount: 0,
        createdAt: now - 7000,
      },
      // Social Platforms
      {
        id: 'fb-main',
        platformId: 'facebook',
        name: 'Facebook',
        url: 'https://www.facebook.com',
        unreadCount: 0,
        createdAt: now - 6000,
      },
      {
        id: 'msg-main',
        platformId: 'messenger',
        name: 'Messenger',
        url: 'https://www.messenger.com',
        unreadCount: 0,
        createdAt: now - 5000,
      },
      {
        id: 'ig-main',
        platformId: 'instagram',
        name: 'Instagram',
        url: 'https://www.instagram.com',
        unreadCount: 0,
        createdAt: now - 4000,
      },
      {
        id: 'tt-main',
        platformId: 'tiktok',
        name: 'TikTok',
        url: 'https://www.tiktok.com',
        unreadCount: 0,
        createdAt: now - 3000,
      },
      {
        id: 'sc-main',
        platformId: 'snapchat',
        name: 'Snapchat',
        url: 'https://web.snapchat.com',
        unreadCount: 0,
        createdAt: now - 2000,
      },
      {
        id: 'tg-main',
        platformId: 'telegram',
        name: 'Telegram',
        url: 'https://web.telegram.org',
        unreadCount: 0,
        createdAt: now - 1000,
      },
      {
        id: 'x-main',
        platformId: 'x',
        name: 'X',
        url: 'https://x.com',
        unreadCount: 0,
        createdAt: now,
      },
    ];
  }

  public getSocialAccounts(): SocialAccount[] {
    try {
      if (fs.existsSync(this.socialAccountsFile)) {
        const raw = fs.readFileSync(this.socialAccountsFile, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Pre-seed default WhatsApp accounts if no WhatsApp accounts exist yet
          const hasWhatsApp = parsed.some((a) => a.platformId === 'whatsapp');
          if (!hasWhatsApp) {
            const defaultWhatsApp = this.getInitialSocialAccounts().filter(
              (a) => a.platformId === 'whatsapp'
            );
            const merged = [...defaultWhatsApp, ...parsed];
            this.saveSocialAccounts(merged);
            return merged;
          }
          return parsed;
        }
      }
    } catch (e) {
      console.error('Error reading social accounts:', e);
    }
    const initial = this.getInitialSocialAccounts();
    this.saveSocialAccounts(initial);
    return initial;
  }

  public saveSocialAccounts(accounts: SocialAccount[]) {
    try {
      fs.writeFileSync(this.socialAccountsFile, JSON.stringify(accounts, null, 2), 'utf-8');
      this.syncConsolidatedStore();
    } catch (e) {
      console.error('Error saving social accounts:', e);
    }
  }

  public addSocialAccount(
    platformId: SocialPlatformId,
    name: string,
    customUrl?: string
  ): SocialAccount {
    const accounts = this.getSocialAccounts();
    const defaultUrls: Record<SocialPlatformId, string> = {
      whatsapp: 'https://web.whatsapp.com',
      facebook: 'https://www.facebook.com',
      messenger: 'https://www.messenger.com',
      instagram: 'https://www.instagram.com',
      tiktok: 'https://www.tiktok.com',
      snapchat: 'https://web.snapchat.com',
      telegram: 'https://web.telegram.org',
      x: 'https://x.com',
    };
    const id = `${platformId}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const newAccount: SocialAccount = {
      id,
      platformId,
      name,
      url: customUrl || defaultUrls[platformId] || 'https://www.google.com',
      unreadCount: 0,
      createdAt: Date.now(),
    };
    accounts.push(newAccount);
    this.saveSocialAccounts(accounts);
    return newAccount;
  }

  public updateSocialAccount(id: string, updates: Partial<SocialAccount>): SocialAccount | null {
    const accounts = this.getSocialAccounts();
    const index = accounts.findIndex((a) => a.id === id);
    if (index === -1) return null;
    accounts[index] = { ...accounts[index], ...updates };
    this.saveSocialAccounts(accounts);
    return accounts[index];
  }

  public deleteSocialAccount(id: string): boolean {
    let accounts = this.getSocialAccounts();
    const originalLength = accounts.length;
    accounts = accounts.filter((a) => a.id !== id);
    if (accounts.length !== originalLength) {
      this.saveSocialAccounts(accounts);
      return true;
    }
    return false;
  }

  public getInitialProfiles(): Profile[] {
    return [
      {
        id: 'boatengkojoalfred',
        name: 'Boatengkojoalfred',
        email: 'boatengkojoalfred@gmail.com',
        avatarUrl: '',
        color: '#10b981',
        isSignedIn: true,
        createdAt: Date.now() - 60000 * 5,
      },
      {
        id: 'faithavenuehospital',
        name: 'Faithavenuehospitalandpluslab',
        email: 'faithavenuehospital@gmail.com',
        avatarUrl: '',
        color: '#06b6d4',
        isSignedIn: false,
        createdAt: Date.now() - 60000 * 4,
      },
    ];
  }

  public getProfiles(): Profile[] {
    try {
      if (fs.existsSync(this.profilesFile)) {
        const raw = fs.readFileSync(this.profilesFile, 'utf-8');
        const profiles = JSON.parse(raw);
        if (Array.isArray(profiles) && profiles.length > 0) {
          // Clean up old obsolete demo profiles, keeping Boatengkojoalfred and Faithavenuehospitalandpluslab plus any custom user profiles
          const obsoleteIds = new Set(['alfred', 'citakay-imports', 'kojoboatengveo', 'drdianaowusuafriyie']);
          const cleaned = profiles.filter((p) => !obsoleteIds.has(p.id));

          // Ensure starter profiles are present
          const starters = this.getInitialProfiles();
          for (const starter of starters) {
            if (!cleaned.some((p) => p.id === starter.id)) {
              cleaned.push(starter);
            }
          }

          if (cleaned.length !== profiles.length) {
            this.saveProfiles(cleaned);
          }
          return cleaned;
        }
      }
    } catch (e) {
      console.error('Error reading profiles:', e);
    }
    const initial = this.getInitialProfiles();
    this.saveProfiles(initial);
    return initial;
  }

  public saveProfiles(profiles: Profile[]) {
    try {
      fs.writeFileSync(this.profilesFile, JSON.stringify(profiles, null, 2), 'utf-8');
      this.syncConsolidatedStore();
    } catch (e) {
      console.error('Error saving profiles:', e);
    }
  }

  public getSettings(): AppSettings {
    const defaultSettings: AppSettings = {
      theme: 'emerald',
      activeProfileId: 'boatengkojoalfred',
      heroPortraitPath: '',
      pinCode: '1234',
      touchIdEnabled: true,
      autoLockMinutes: 0, // 0 = disabled
      openSourceEndpoints: {
        postiz: 'http://localhost:3000',
        openwhispr: 'http://localhost:8000',
        appflowy: 'http://localhost:8080',
        nocodb: 'http://localhost:8082',
        voicestudio: 'http://localhost:7860',
        openGenerativeAi: 'http://localhost:5000',
        seedvr2: 'http://localhost:7865',
      },
      bookmarks: [
        { id: '1', title: 'YouTube', url: 'https://www.youtube.com' },
        { id: '2', title: 'Gmail', url: 'https://mail.google.com' },
        { id: '3', title: 'Canva', url: 'https://www.canva.com' },
        { id: '4', title: 'WhatsApp', url: 'https://web.whatsapp.com' },
        { id: '5', title: 'Instagram', url: 'https://www.instagram.com' },
      ],
      scratchpad: `# AKB Studio Daily Scratchpad\n\n- [ ] Review social schedule in Postiz\n- [ ] Process client photoshoot in SeedVR2\n- [ ] Export batch invoice PDF with built-in PDF Suite\n\nPrompt Vault:\n"Create a high-impact Instagram reel hook for visual storytelling and studio brand awareness in Accra, Ghana."`,
      promptVault: [
        {
          id: '1',
          title: 'YouTube Cinematic Description',
          content: 'Title: [Project Title]\nIn this project, we explore cinematic visual grading and storytelling in Accra, Ghana. Captured on high dynamic range cameras and edited in AKB Studio OS.\n\nSubscribe for more creative workflows & tech.',
          tags: ['YouTube', 'Video', 'Creative'],
        },
        {
          id: '2',
          title: 'Client Shoot Delivery Email',
          content: 'Hello [Client Name],\n\nThank you for choosing AKB Studio! Your photo & video gallery is now live and ready for download. Please find your high-resolution assets attached.\n\nWarm regards,\nAlfred Boateng | AKB Studio',
          tags: ['Client', 'Email', 'Business'],
        },
        {
          id: '3',
          title: 'Social Reel Hook & Caption',
          content: 'Behind the scenes at AKB Studio: How we turn raw ideas into finished brand assets in record time.\n\nWhat is your go-to creative setup? Let us know in the comments below! #AKBStudio #AccraCreatives #VisualProduction',
          tags: ['Instagram', 'TikTok', 'Social'],
        },
      ],
    };

    try {
      if (fs.existsSync(this.settingsFile)) {
        const raw = fs.readFileSync(this.settingsFile, 'utf-8');
        const parsed = JSON.parse(raw);
        const obsoleteIds = new Set(['alfred', 'citakay-imports', 'kojoboatengveo', 'drdianaowusuafriyie']);
        if (obsoleteIds.has(parsed.activeProfileId)) {
          parsed.activeProfileId = 'boatengkojoalfred';
          this.saveSettings(parsed);
        }
        return { ...defaultSettings, ...parsed };
      }
    } catch (e) {
      console.error('Error reading settings:', e);
    }

    try {
      fs.writeFileSync(this.settingsFile, JSON.stringify(defaultSettings, null, 2), 'utf-8');
    } catch (e) {
      console.error('Error initializing settings file:', e);
    }
    return defaultSettings;
  }

  public saveSettings(settings: Partial<AppSettings>): AppSettings {
    let current: AppSettings;
    try {
      if (fs.existsSync(this.settingsFile)) {
        const raw = fs.readFileSync(this.settingsFile, 'utf-8');
        current = JSON.parse(raw);
      } else {
        current = this.getSettings();
      }
    } catch (e) {
      current = this.getSettings();
    }

    const updated = { ...current, ...settings };
    try {
      fs.writeFileSync(this.settingsFile, JSON.stringify(updated, null, 2), 'utf-8');
      this.syncConsolidatedStore();
    } catch (e) {
      console.error('Error saving settings:', e);
    }
    return updated;
  }

  public getAllBookmarks(): Bookmark[] {
    try {
      if (fs.existsSync(this.bookmarksFile)) {
        const raw = fs.readFileSync(this.bookmarksFile, 'utf-8');
        const list = JSON.parse(raw);
        if (Array.isArray(list)) return list;
      }
    } catch (e) {
      console.warn('Error reading bookmarks.json:', e);
    }

    // Default starter bookmarks if none exist
    const starters: Bookmark[] = [
      {
        id: 'bm-yt',
        profileId: 'boatengkojoalfred',
        title: 'YouTube',
        url: 'https://www.youtube.com',
        favicon: 'https://www.google.com/s2/favicons?domain=youtube.com&sz=32',
        createdAt: Date.now() - 5000,
      },
      {
        id: 'bm-gmail',
        profileId: 'boatengkojoalfred',
        title: 'Gmail',
        url: 'https://mail.google.com',
        favicon: 'https://www.google.com/s2/favicons?domain=mail.google.com&sz=32',
        createdAt: Date.now() - 4000,
      },
      {
        id: 'bm-canva',
        profileId: 'boatengkojoalfred',
        title: 'Canva',
        url: 'https://www.canva.com',
        favicon: 'https://www.google.com/s2/favicons?domain=canva.com&sz=32',
        createdAt: Date.now() - 3000,
      },
      {
        id: 'bm-ig',
        profileId: 'boatengkojoalfred',
        title: 'Instagram',
        url: 'https://www.instagram.com',
        favicon: 'https://www.google.com/s2/favicons?domain=instagram.com&sz=32',
        createdAt: Date.now() - 2000,
      },
      {
        id: 'bm-tiktok',
        profileId: 'boatengkojoalfred',
        title: 'TikTok',
        url: 'https://www.tiktok.com',
        favicon: 'https://www.google.com/s2/favicons?domain=tiktok.com&sz=32',
        createdAt: Date.now() - 1000,
      },
    ];
    this.saveAllBookmarks(starters);
    return starters;
  }

  public saveAllBookmarks(bookmarks: Bookmark[]) {
    try {
      fs.writeFileSync(this.bookmarksFile, JSON.stringify(bookmarks, null, 2), 'utf-8');
      this.syncConsolidatedStore();
    } catch (e) {
      console.error('Error saving bookmarks.json:', e);
    }
  }

  public getBookmarks(profileId: string = 'boatengkojoalfred'): Bookmark[] {
    const all = this.getAllBookmarks();
    return all.filter((b) => b.profileId === profileId);
  }

  public addBookmark(
    profileId: string,
    bookmark: { title: string; url: string; favicon?: string }
  ): Bookmark {
    const all = this.getAllBookmarks();
    // Clean URL
    const targetUrl = (bookmark.url || '').trim();
    const existing = all.find((b) => b.profileId === profileId && b.url === targetUrl);
    if (existing) {
      existing.title = bookmark.title || existing.title;
      if (bookmark.favicon) existing.favicon = bookmark.favicon;
      this.saveAllBookmarks(all);
      return existing;
    }

    let favicon = bookmark.favicon;
    if (!favicon && targetUrl) {
      try {
        const domain = new URL(targetUrl).hostname;
        favicon = `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;
      } catch {}
    }

    const newBm: Bookmark = {
      id: `bm-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
      profileId,
      title: bookmark.title || 'Bookmark',
      url: targetUrl,
      favicon,
      createdAt: Date.now(),
    };

    all.push(newBm);
    this.saveAllBookmarks(all);
    return newBm;
  }

  public removeBookmark(profileId: string, idOrUrl: string): boolean {
    const all = this.getAllBookmarks();
    const lenBefore = all.length;
    const remaining = all.filter(
      (b) => !(b.profileId === profileId && (b.id === idOrUrl || b.url === idOrUrl))
    );
    if (remaining.length !== lenBefore) {
      this.saveAllBookmarks(remaining);
      return true;
    }
    return false;
  }

  public updateBookmark(
    profileId: string,
    id: string,
    updates: Partial<Bookmark>
  ): Bookmark | null {
    const all = this.getAllBookmarks();
    const found = all.find((b) => b.profileId === profileId && b.id === id);
    if (!found) return null;

    Object.assign(found, updates);
    this.saveAllBookmarks(all);
    return found;
  }
}
