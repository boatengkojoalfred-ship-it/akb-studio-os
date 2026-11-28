import { app } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { AppStore } from './store';
import { Bookmark } from './types';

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

export class BrowserImporter {
  private userDataPath: string;
  private vaultFile: string;

  constructor() {
    this.userDataPath = app.getPath('userData');
    this.vaultFile = path.join(this.userDataPath, 'vault.json');
  }

  public detectBrowserProfiles(): DetectedBrowserProfile[] {
    const results: DetectedBrowserProfile[] = [];
    const isWin = process.platform === 'win32';
    const home = process.env.HOME || '';
    const localAppData = process.env.LOCALAPPDATA || '';

    const browserRoots: Array<{ browser: 'Chrome' | 'Brave' | 'Edge'; dir: string }> = [];

    if (isWin) {
      if (localAppData) {
        browserRoots.push({
          browser: 'Chrome',
          dir: path.join(localAppData, 'Google', 'Chrome', 'User Data'),
        });
        browserRoots.push({
          browser: 'Brave',
          dir: path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'User Data'),
        });
        browserRoots.push({
          browser: 'Edge',
          dir: path.join(localAppData, 'Microsoft', 'Edge', 'User Data'),
        });
      }
    } else {
      if (home) {
        browserRoots.push({
          browser: 'Chrome',
          dir: path.join(home, 'Library', 'Application Support', 'Google', 'Chrome'),
        });
        browserRoots.push({
          browser: 'Brave',
          dir: path.join(home, 'Library', 'Application Support', 'BraveSoftware', 'Brave-Browser'),
        });
        browserRoots.push({
          browser: 'Edge',
          dir: path.join(home, 'Library', 'Application Support', 'Microsoft Edge'),
        });
      }
    }

    for (const b of browserRoots) {
      if (!fs.existsSync(b.dir)) continue;

      const localStatePath = path.join(b.dir, 'Local State');
      let infoCache: Record<string, any> = {};

      if (fs.existsSync(localStatePath)) {
        try {
          const raw = fs.readFileSync(localStatePath, 'utf-8');
          const parsed = JSON.parse(raw);
          infoCache = parsed?.profile?.info_cache || {};
        } catch (e) {
          console.warn('Error reading Local State for ' + b.browser, e);
        }
      }

      // Also ensure "Default" profile is checked even if not in info_cache
      const foldersToCheck = new Set<string>([...Object.keys(infoCache), 'Default']);

      for (const folder of foldersToCheck) {
        const bookmarksPath = path.join(b.dir, folder, 'Bookmarks');
        if (fs.existsSync(bookmarksPath)) {
          const count = this.countBookmarksInJson(bookmarksPath);
          const meta = infoCache[folder] || {};
          const name = meta.name || folder;
          const email = meta.user_name || '';
          const displayName = email ? `${name} (${email})` : name;

          results.push({
            browser: b.browser,
            profileFolder: folder,
            displayName,
            email,
            bookmarksPath,
            bookmarkCount: count,
          });
        }
      }
    }

    return results;
  }

  private countBookmarksInJson(filePath: string): number {
    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const data = JSON.parse(raw);
      let count = 0;
      const walk = (node: any) => {
        if (!node) return;
        if (node.type === 'url') count++;
        if (Array.isArray(node.children)) {
          for (const c of node.children) walk(c);
        }
      };
      if (data.roots) {
        for (const k of Object.keys(data.roots)) {
          walk(data.roots[k]);
        }
      }
      return count;
    } catch {
      return 0;
    }
  }

  public extractBookmarksFromJson(filePath: string): Array<{ title: string; url: string; favicon?: string }> {
    const bookmarks: Array<{ title: string; url: string; favicon?: string }> = [];
    try {
      if (!fs.existsSync(filePath)) return [];
      const raw = fs.readFileSync(filePath, 'utf-8');
      const data = JSON.parse(raw);

      const walk = (node: any) => {
        if (!node) return;
        if (node.type === 'url' && node.url && !node.url.startsWith('chrome://') && !node.url.startsWith('edge://')) {
          let favicon = '';
          try {
            const domain = new URL(node.url).hostname;
            favicon = `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;
          } catch {}

          bookmarks.push({
            title: node.name || 'Bookmark',
            url: node.url,
            favicon,
          });
        }
        if (Array.isArray(node.children)) {
          for (const child of node.children) {
            walk(child);
          }
        }
      };

      if (data.roots) {
        if (data.roots.bookmark_bar) walk(data.roots.bookmark_bar);
        if (data.roots.other) walk(data.roots.other);
        if (data.roots.synced) walk(data.roots.synced);
      }
    } catch (e) {
      console.warn('extractBookmarksFromJson error:', e);
    }
    return bookmarks;
  }

  public extractBookmarksFromHtml(htmlContent: string): Array<{ title: string; url: string; favicon?: string }> {
    const bookmarks: Array<{ title: string; url: string; favicon?: string }> = [];
    // Match standard Netscape HTML bookmarks format: <A HREF="url" ICON="icon">Title</A>
    const regex = /<A\s+[^>]*?HREF=["']([^"']+)["'][^>]*>(.*?)<\/A>/gi;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(htmlContent)) !== null) {
      const url = match[1]?.trim();
      let title = match[2]?.replace(/<[^>]+>/g, '').trim();
      if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
        let favicon = '';
        try {
          const domain = new URL(url).hostname;
          favicon = `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;
        } catch {}

        bookmarks.push({
          title: title || 'Bookmark',
          url,
          favicon,
        });
      }
    }
    return bookmarks;
  }

  public importBookmarksToProfile(
    bookmarksPathOrHtml: string,
    profileId: string,
    store: AppStore,
    isHtmlContent: boolean = false
  ): Bookmark[] {
    const rawItems = isHtmlContent
      ? this.extractBookmarksFromHtml(bookmarksPathOrHtml)
      : this.extractBookmarksFromJson(bookmarksPathOrHtml);

    const imported: Bookmark[] = [];
    for (const item of rawItems) {
      const b = store.addBookmark(profileId, {
        title: item.title,
        url: item.url,
        favicon: item.favicon,
      });
      imported.push(b);
    }
    return imported;
  }

  public parsePasswordsCsv(csvContent: string): VaultCredential[] {
    const list: VaultCredential[] = [];
    const lines = csvContent.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return list;

    // Standard Chrome password CSV header: name,url,username,password
    const header = lines[0].toLowerCase().split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    const nameIdx = header.findIndex((h) => h === 'name' || h === 'title');
    const urlIdx = header.findIndex((h) => h === 'url');
    const userIdx = header.findIndex((h) => h === 'username' || h === 'user' || h === 'email');
    const passIdx = header.findIndex((h) => h === 'password' || h === 'pass');

    for (let i = 1; i < lines.length; i++) {
      const row = lines[i];
      // Basic CSV token parser handling quotes
      const cells: string[] = [];
      let inQuotes = false;
      let current = '';
      for (let c = 0; c < row.length; c++) {
        const char = row[c];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          cells.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      cells.push(current.trim());

      const name = nameIdx !== -1 && cells[nameIdx] ? cells[nameIdx].replace(/^"|"$/g, '') : '';
      const url = urlIdx !== -1 && cells[urlIdx] ? cells[urlIdx].replace(/^"|"$/g, '') : '';
      const username = userIdx !== -1 && cells[userIdx] ? cells[userIdx].replace(/^"|"$/g, '') : '';
      const password = passIdx !== -1 && cells[passIdx] ? cells[passIdx].replace(/^"|"$/g, '') : '';

      if (username || password || url) {
        list.push({
          id: `cred-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
          name: name || (url ? new URL(url).hostname : 'Saved Account'),
          url: url || 'https://www.google.com',
          username,
          password,
          createdAt: Date.now(),
        });
      }
    }
    return list;
  }

  public getVaultCredentials(): VaultCredential[] {
    try {
      if (fs.existsSync(this.vaultFile)) {
        const raw = fs.readFileSync(this.vaultFile, 'utf-8');
        const list = JSON.parse(raw);
        if (Array.isArray(list)) return list;
      }
    } catch (e) {
      console.warn('getVaultCredentials error:', e);
    }
    return [];
  }

  public saveVaultCredentials(credentials: VaultCredential[]) {
    try {
      fs.writeFileSync(this.vaultFile, JSON.stringify(credentials, null, 2), 'utf-8');
    } catch (e) {
      console.warn('saveVaultCredentials error:', e);
    }
  }

  public deleteVaultCredential(id: string): boolean {
    const list = this.getVaultCredentials();
    const filtered = list.filter((c) => c.id !== id);
    if (filtered.length !== list.length) {
      this.saveVaultCredentials(filtered);
      return true;
    }
    return false;
  }

  public autoImportLocalChromeIfPresent(store: AppStore) {
    try {
      const profiles = this.detectBrowserProfiles();
      if (profiles.length === 0) return;

      // Find Boatengkojoalfred profile or Default profile in Chrome
      const alfredChrome =
        profiles.find(
          (p) =>
            p.browser === 'Chrome' &&
            (p.displayName.toLowerCase().includes('boatengkojoalfred') ||
              p.email.toLowerCase().includes('boatengkojoalfred@gmail.com') ||
              p.profileFolder === 'Profile 19')
        ) || profiles.find((p) => p.browser === 'Chrome' && p.profileFolder === 'Default');

      if (alfredChrome) {
        const existingAlfredBookmarks = store.getBookmarks('boatengkojoalfred');
        // If current bookmarks are minimal starter bookmarks (<= 5), import real Chrome bookmarks
        if (existingAlfredBookmarks.length <= 5) {
          console.log(`[BrowserImporter] Auto-importing Chrome bookmarks from ${alfredChrome.displayName} into boatengkojoalfred`);
          this.importBookmarksToProfile(alfredChrome.bookmarksPath, 'boatengkojoalfred', store);
        }
      }

      // Find Faith Avenue Hospital profile in Chrome
      const faithChrome = profiles.find(
        (p) =>
          p.browser === 'Chrome' &&
          (p.displayName.toLowerCase().includes('faithavenuehospital') ||
            p.email.toLowerCase().includes('faithavenuehospital') ||
            p.profileFolder === 'Profile 21')
      );

      if (faithChrome) {
        const existingFaithBookmarks = store.getBookmarks('faithavenuehospital');
        if (existingFaithBookmarks.length <= 5) {
          console.log(`[BrowserImporter] Auto-importing Chrome bookmarks from ${faithChrome.displayName} into faithavenuehospital`);
          this.importBookmarksToProfile(faithChrome.bookmarksPath, 'faithavenuehospital', store);
        }
      }
    } catch (e) {
      console.warn('autoImportLocalChromeIfPresent error:', e);
    }
  }
}

export const globalBrowserImporter = new BrowserImporter();
