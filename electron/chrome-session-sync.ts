import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as crypto from 'crypto';
import { execSync, execFileSync } from 'child_process';
import { Session } from 'electron';
import { Profile } from './types';

export interface ChromeProfileInfo {
  browser: 'Chrome' | 'Brave' | 'Edge';
  folder: string;
  name: string;
  email: string;
  displayName: string;
  cookiesPath: string;
  hasCookies: boolean;
}

export interface SyncCookiesResult {
  success: boolean;
  count: number;
  message?: string;
  chromeProfile?: ChromeProfileInfo;
}

export class ChromeSessionSync {
  private macKeychainPasswordCache: string | null = null;
  private windowsMasterKeyCache: Buffer | null = null;

  public getChromeDataRoot(): string {
    const isWin = process.platform === 'win32';
    if (isWin) {
      const localAppData = process.env.LOCALAPPDATA || '';
      return path.join(localAppData, 'Google', 'Chrome', 'User Data');
    }
    const home = process.env.HOME || os.homedir();
    return path.join(home, 'Library', 'Application Support', 'Google', 'Chrome');
  }

  public detectChromeProfiles(): ChromeProfileInfo[] {
    const results: ChromeProfileInfo[] = [];
    const root = this.getChromeDataRoot();
    if (!fs.existsSync(root)) return results;

    const localStatePath = path.join(root, 'Local State');
    let infoCache: Record<string, any> = {};

    if (fs.existsSync(localStatePath)) {
      try {
        const raw = fs.readFileSync(localStatePath, 'utf-8');
        const parsed = JSON.parse(raw);
        infoCache = parsed?.profile?.info_cache || {};
      } catch (e) {
        console.warn('Error reading Chrome Local State:', e);
      }
    }

    const foldersToCheck = new Set<string>([...Object.keys(infoCache), 'Default']);

    // Check directory entries in case more Profile folders exist
    try {
      const entries = fs.readdirSync(root, { withFileTypes: true });
      for (const ent of entries) {
        if (ent.isDirectory() && (ent.name === 'Default' || ent.name.startsWith('Profile '))) {
          foldersToCheck.add(ent.name);
        }
      }
    } catch {}

    for (const folder of foldersToCheck) {
      const profileDir = path.join(root, folder);
      if (!fs.existsSync(profileDir)) continue;

      // Cookies can be located in <profile>/Cookies or <profile>/Network/Cookies
      let cookiesPath = path.join(profileDir, 'Cookies');
      if (!fs.existsSync(cookiesPath)) {
        const netPath = path.join(profileDir, 'Network', 'Cookies');
        if (fs.existsSync(netPath)) {
          cookiesPath = netPath;
        }
      }

      const hasCookies = fs.existsSync(cookiesPath);
      const meta = infoCache[folder] || {};
      const name = meta.name || folder;
      const email = meta.user_name || '';
      const displayName = email ? `${name} (${email})` : name;

      results.push({
        browser: 'Chrome',
        folder,
        name,
        email,
        displayName,
        cookiesPath,
        hasCookies,
      });
    }

    // Sort: Default, Profile 19, Profile 21, then numerically
    return results.sort((a, b) => {
      if (a.folder === 'Profile 19') return -1;
      if (b.folder === 'Profile 19') return 1;
      if (a.folder === 'Profile 21') return -1;
      if (b.folder === 'Profile 21') return 1;
      if (a.folder === 'Default') return -1;
      if (b.folder === 'Default') return 1;
      return a.folder.localeCompare(b.folder, undefined, { numeric: true });
    });
  }

  public findBestChromeProfile(
    target: { id?: string; name?: string; email?: string },
    preferredFolder?: string
  ): ChromeProfileInfo | null {
    const profiles = this.detectChromeProfiles();
    if (profiles.length === 0) return null;

    if (preferredFolder) {
      const matched = profiles.find((p) => p.folder.toLowerCase() === preferredFolder.toLowerCase());
      if (matched) return matched;
    }

    const tId = (target.id || '').toLowerCase();
    const tName = (target.name || '').toLowerCase();
    const tEmail = (target.email || '').toLowerCase();

    // 1. Guaranteed mappings for workspace profiles
    if (tId.includes('boateng') || tId.includes('alfred') || tName.includes('boateng') || tName.includes('alfred')) {
      const p19 = profiles.find((p) => p.folder === 'Profile 19');
      if (p19) return p19;
    }

    if (tId.includes('faith') || tId.includes('hospital') || tName.includes('faith') || tName.includes('hospital')) {
      const p21 = profiles.find((p) => p.folder === 'Profile 21');
      if (p21) return p21;
    }

    // 2. Email exact or prefix match
    if (tEmail) {
      const emailMatch = profiles.find((p) => p.email.toLowerCase() === tEmail);
      if (emailMatch) return emailMatch;
      const emailPrefix = tEmail.split('@')[0];
      const prefixMatch = profiles.find((p) => p.email.toLowerCase().startsWith(emailPrefix));
      if (prefixMatch) return prefixMatch;
    }

    // 3. Name match
    if (tName) {
      const nameMatch = profiles.find(
        (p) => p.name.toLowerCase() === tName || p.displayName.toLowerCase().includes(tName)
      );
      if (nameMatch) return nameMatch;
    }

    // 4. Fallback to first profile that actually has cookies
    const withCookies = profiles.find((p) => p.hasCookies);
    if (withCookies) return withCookies;

    return profiles[0] || null;
  }

  private getMacKeychainPassword(): string {
    if (this.macKeychainPasswordCache) return this.macKeychainPasswordCache;
    try {
      const stdout = execSync('security find-generic-password -s "Chrome Safe Storage" -w', {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      this.macKeychainPasswordCache = stdout.trim();
      return this.macKeychainPasswordCache;
    } catch (e) {
      console.warn('Could not read macOS Keychain Chrome Safe Storage password:', e);
      return '';
    }
  }

  private getWindowsMasterKey(): Buffer | null {
    if (this.windowsMasterKeyCache) return this.windowsMasterKeyCache;
    const root = this.getChromeDataRoot();
    const localState = path.join(root, 'Local State');
    if (!fs.existsSync(localState)) return null;
    try {
      const raw = fs.readFileSync(localState, 'utf8');
      const json = JSON.parse(raw);
      const encKeyB64 = json?.os_crypt?.encrypted_key;
      if (!encKeyB64) return null;
      const encKeyBuf = Buffer.from(encKeyB64, 'base64');
      if (encKeyBuf.subarray(0, 5).toString('utf8') !== 'DPAPI') return null;
      const payloadB64 = encKeyBuf.subarray(5).toString('base64');
      const psScript = `Add-Type -AssemblyName System.Security; [Convert]::ToBase64String([System.Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String('${payloadB64}'), $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser))`;
      const resB64 = execSync(`powershell.exe -NoProfile -Command "${psScript}"`, {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore'],
      }).trim();
      this.windowsMasterKeyCache = Buffer.from(resB64, 'base64');
      return this.windowsMasterKeyCache;
    } catch (e) {
      console.warn('Could not extract Windows DPAPI master key for Chrome:', e);
      return null;
    }
  }

  private decryptMacCookieValue(hexVal: string, derivedKey: Buffer): string {
    if (!hexVal) return '';
    try {
      const buf = Buffer.from(hexVal, 'hex');
      const prefix = buf.subarray(0, 3).toString('utf8');
      if (prefix !== 'v10' && prefix !== 'v11') {
        return buf.toString('utf8');
      }
      const ciphertext = buf.subarray(3);
      const iv = Buffer.alloc(16, ' ');
      const decipher = crypto.createDecipheriv('aes-128-cbc', derivedKey, iv);
      decipher.setAutoPadding(true);
      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      // macOS Chrome OSCrypt prepends 32-byte HMAC header
      if (decrypted.length > 32) {
        return decrypted.subarray(32).toString('utf8');
      }
      return decrypted.toString('utf8');
    } catch {
      return '';
    }
  }

  private decryptWindowsCookieValue(hexVal: string, masterKey: Buffer): string {
    if (!hexVal) return '';
    try {
      const buf = Buffer.from(hexVal, 'hex');
      const prefix = buf.subarray(0, 3).toString('utf8');
      if (prefix !== 'v10' && prefix !== 'v11') {
        return buf.toString('utf8');
      }
      // 3 bytes prefix ('v10'/'v11'), 12 bytes nonce, ciphertext..., last 16 bytes auth tag
      const nonce = buf.subarray(3, 15);
      const ciphertext = buf.subarray(15, buf.length - 16);
      const tag = buf.subarray(buf.length - 16);
      const decipher = crypto.createDecipheriv('aes-256-gcm', masterKey, nonce);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      return decrypted.toString('utf8');
    } catch {
      return '';
    }
  }

  private queryCookiesDb(dbPath: string, query: string): string {
    try {
      return execFileSync('sqlite3', [dbPath, query], {
        encoding: 'utf8',
        maxBuffer: 25 * 1024 * 1024,
      });
    } catch (err) {
      try {
        const pyScript = `import sqlite3, sys
conn = sqlite3.connect(sys.argv[1])
cur = conn.cursor()
cur.execute(sys.argv[2])
for row in cur.fetchall():
    print("|".join("" if v is None else str(v) for v in row))
conn.close()`;
        return execFileSync('python3', ['-c', pyScript, dbPath, query], {
          encoding: 'utf8',
          maxBuffer: 25 * 1024 * 1024,
        });
      } catch (pyErr) {
        console.warn('Failed querying cookies database:', err, pyErr);
        return '';
      }
    }
  }

  public async syncCookiesToSession(
    sess: Session,
    chromeProfileFolder?: string,
    targetProfile?: { id?: string; name?: string; email?: string }
  ): Promise<SyncCookiesResult> {
    const matchedProfile = this.findBestChromeProfile(targetProfile || {}, chromeProfileFolder);
    if (!matchedProfile || !matchedProfile.hasCookies) {
      return {
        success: false,
        count: 0,
        message: `No active Chrome cookie database found for profile ${chromeProfileFolder || targetProfile?.name || 'Default'}`,
      };
    }

    const isMac = process.platform === 'darwin';
    let macKey: Buffer | null = null;
    let winMasterKey: Buffer | null = null;

    if (isMac) {
      const pass = this.getMacKeychainPassword();
      if (!pass) {
        return {
          success: false,
          count: 0,
          message: 'Could not retrieve Chrome Safe Storage key from macOS Keychain.',
        };
      }
      macKey = crypto.pbkdf2Sync(pass, 'saltysalt', 1003, 16, 'sha1');
    } else if (process.platform === 'win32') {
      winMasterKey = this.getWindowsMasterKey();
    }

    // Safely copy the SQLite database and WAL to a temporary location to prevent file locks
    const tempDir = os.tmpdir();
    const tempBase = `akb_chrome_cookies_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const tempDbPath = path.join(tempDir, `${tempBase}.db`);

    try {
      fs.copyFileSync(matchedProfile.cookiesPath, tempDbPath);
      if (fs.existsSync(`${matchedProfile.cookiesPath}-wal`)) {
        try {
          fs.copyFileSync(`${matchedProfile.cookiesPath}-wal`, `${tempDbPath}-wal`);
        } catch {}
      }
      if (fs.existsSync(`${matchedProfile.cookiesPath}-shm`)) {
        try {
          fs.copyFileSync(`${matchedProfile.cookiesPath}-shm`, `${tempDbPath}-shm`);
        } catch {}
      }
    } catch (e) {
      return {
        success: false,
        count: 0,
        message: `Failed copying Chrome cookies file: ${(e as any)?.message || e}`,
      };
    }

    let importedCount = 0;

    try {
      // Query Google, YouTube, and Canva session cookies
      const query = `SELECT host_key, name, path, is_secure, is_httponly, expires_utc, samesite, hex(encrypted_value), value FROM cookies WHERE host_key LIKE '%.google.com' OR host_key LIKE '%.youtube.com' OR host_key LIKE '%.canva.com' OR host_key LIKE '%google.com' OR host_key LIKE '%youtube.com' OR host_key LIKE '%canva.com';`;
      const stdout = this.queryCookiesDb(tempDbPath, query);

      if (!stdout || stdout.trim().length === 0) {
        return {
          success: true,
          count: 0,
          chromeProfile: matchedProfile,
          message: 'No Google/YouTube/Canva session cookies found in selected profile.',
        };
      }

      const rows = stdout.trim().split('\n');

      for (const row of rows) {
        if (!row) continue;
        const parts = row.split('|');
        if (parts.length < 9) continue;

        const hostKey = parts[0];
        const name = parts[1];
        const cookiePath = parts[2] || '/';
        const isSecure = parts[3] === '1';
        const isHttpOnly = parts[4] === '1';
        const expiresUtc = Number(parts[5]) || 0;
        const sameSiteRaw = Number(parts[6]);
        const hexVal = parts[7];
        const rawVal = parts[8];

        let decryptedValue = '';
        if (isMac && macKey) {
          decryptedValue = this.decryptMacCookieValue(hexVal, macKey);
        } else if (winMasterKey) {
          decryptedValue = this.decryptWindowsCookieValue(hexVal, winMasterKey);
        }

        const finalValue = decryptedValue || rawVal;
        if (!finalValue) continue;

        const cleanHost = hostKey.startsWith('.') ? hostKey.slice(1) : hostKey;
        const scheme = isSecure ? 'https' : 'http';
        const url = `${scheme}://${cleanHost}${cookiePath.startsWith('/') ? cookiePath : '/' + cookiePath}`;

        let sameSite: 'unspecified' | 'no_restriction' | 'lax' | 'strict' = 'no_restriction';
        if (sameSiteRaw === 1) sameSite = 'lax';
        else if (sameSiteRaw === 2) sameSite = 'strict';
        else if (sameSiteRaw === -1) sameSite = 'unspecified';

        let expirationDate: number | undefined;
        if (expiresUtc > 0) {
          const expSec = Math.floor((expiresUtc - 11644473600000000) / 1000000);
          if (expSec > Math.floor(Date.now() / 1000)) {
            expirationDate = expSec;
          }
        }

        const cookieDetails: any = {
          url,
          name,
          value: finalValue,
          domain: hostKey.startsWith('.') ? hostKey : undefined,
          path: cookiePath,
          secure: isSecure,
          httpOnly: isHttpOnly,
          sameSite,
        };

        if (expirationDate) {
          cookieDetails.expirationDate = expirationDate;
        }

        try {
          await sess.cookies.set(cookieDetails);
          importedCount++;
        } catch {
          // If setting with explicit domain fails, retry without domain (host-only)
          try {
            delete cookieDetails.domain;
            await sess.cookies.set(cookieDetails);
            importedCount++;
          } catch {
            // Ignore single malformed cookie rejection
          }
        }
      }

      console.log(
        `[ChromeSessionSync] Successfully imported ${importedCount} cookies from Chrome ${matchedProfile.folder} (${matchedProfile.displayName})`
      );

      return {
        success: true,
        count: importedCount,
        chromeProfile: matchedProfile,
      };
    } finally {
      // Clean up temporary database files
      try {
        if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
        if (fs.existsSync(`${tempDbPath}-wal`)) fs.unlinkSync(`${tempDbPath}-wal`);
        if (fs.existsSync(`${tempDbPath}-shm`)) fs.unlinkSync(`${tempDbPath}-shm`);
      } catch {}
    }
  }
}

export const globalChromeSessionSync = new ChromeSessionSync();
