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
  actualFolder?: string;
  userDataDir?: string;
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
  private windowsMasterKeys = new Map<string, Buffer>();

  public getBrowserDataRoots(): Array<{ browser: 'Chrome' | 'Edge' | 'Brave'; root: string }> {
    const roots: Array<{ browser: 'Chrome' | 'Edge' | 'Brave'; root: string }> = [];
    const isWin = process.platform === 'win32';
    const isMac = process.platform === 'darwin';

    if (isWin) {
      const localAppData =
        process.env.LOCALAPPDATA ||
        process.env.LocalAppData ||
        (process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'AppData', 'Local') : '');
      const appData =
        process.env.APPDATA ||
        process.env.AppData ||
        (process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'AppData', 'Roaming') : '');

      const winCandidates: Array<{ browser: 'Chrome' | 'Edge' | 'Brave'; sub: string[] }> = [
        { browser: 'Chrome', sub: ['Google', 'Chrome', 'User Data'] },
        { browser: 'Edge', sub: ['Microsoft', 'Edge', 'User Data'] },
        { browser: 'Brave', sub: ['BraveSoftware', 'Brave-Browser', 'User Data'] },
      ];

      for (const cand of winCandidates) {
        if (localAppData) {
          const p = path.join(localAppData, ...cand.sub);
          if (fs.existsSync(p) && !roots.some((r) => r.root.toLowerCase() === p.toLowerCase())) {
            roots.push({ browser: cand.browser, root: p });
          }
        }
        if (appData) {
          const p = path.join(appData, ...cand.sub);
          if (fs.existsSync(p) && !roots.some((r) => r.root.toLowerCase() === p.toLowerCase())) {
            roots.push({ browser: cand.browser, root: p });
          }
        }
      }
    } else if (isMac) {
      const home = process.env.HOME || os.homedir();
      const macCandidates: Array<{ browser: 'Chrome' | 'Edge' | 'Brave'; sub: string[] }> = [
        { browser: 'Chrome', sub: ['Library', 'Application Support', 'Google', 'Chrome'] },
        { browser: 'Edge', sub: ['Library', 'Application Support', 'Microsoft Edge'] },
        { browser: 'Brave', sub: ['Library', 'Application Support', 'BraveSoftware', 'Brave-Browser'] },
      ];
      for (const cand of macCandidates) {
        const p = path.join(home, ...cand.sub);
        if (fs.existsSync(p)) {
          roots.push({ browser: cand.browser, root: p });
        }
      }
    } else {
      // Linux
      const home = process.env.HOME || os.homedir();
      const linCandidates: Array<{ browser: 'Chrome' | 'Edge' | 'Brave'; sub: string[] }> = [
        { browser: 'Chrome', sub: ['.config', 'google-chrome'] },
        { browser: 'Edge', sub: ['.config', 'microsoft-edge'] },
        { browser: 'Brave', sub: ['.config', 'BraveSoftware', 'Brave-Browser'] },
      ];
      for (const cand of linCandidates) {
        const p = path.join(home, ...cand.sub);
        if (fs.existsSync(p)) {
          roots.push({ browser: cand.browser, root: p });
        }
      }
    }

    return roots;
  }

  public getChromeDataRoot(): string {
    const isWin = process.platform === 'win32';
    if (isWin) {
      const localAppData =
        process.env.LOCALAPPDATA ||
        process.env.LocalAppData ||
        (process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'AppData', 'Local') : '');
      return path.join(localAppData, 'Google', 'Chrome', 'User Data');
    }
    const home = process.env.HOME || os.homedir();
    return path.join(home, 'Library', 'Application Support', 'Google', 'Chrome');
  }

  public detectChromeProfiles(): ChromeProfileInfo[] {
    const results: ChromeProfileInfo[] = [];
    const roots = this.getBrowserDataRoots();

    if (roots.length === 0) {
      roots.push({ browser: 'Chrome', root: this.getChromeDataRoot() });
    }

    for (const cand of roots) {
      const root = cand.root;
      if (!fs.existsSync(root)) continue;

      const localStatePath = path.join(root, 'Local State');
      let infoCache: Record<string, any> = {};

      if (fs.existsSync(localStatePath)) {
        try {
          const raw = fs.readFileSync(localStatePath, 'utf-8');
          const parsed = JSON.parse(raw);
          infoCache = parsed?.profile?.info_cache || {};
        } catch (e) {
          console.warn(`Error reading Local State in ${root}:`, e);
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

        // Check both Network/Cookies (modern Chromium 96+) and Cookies (legacy)
        let cookiesPath = path.join(profileDir, 'Network', 'Cookies');
        let hasCookies = false;
        if (fs.existsSync(cookiesPath)) {
          hasCookies = true;
        } else {
          const legacyCookies = path.join(profileDir, 'Cookies');
          if (fs.existsSync(legacyCookies)) {
            cookiesPath = legacyCookies;
            hasCookies = true;
          }
        }

        const meta = infoCache[folder] || {};
        let name = meta.name || meta.gaia_name || '';
        let email = meta.user_name || '';

        // If name or email missing from info_cache, inspect Preferences
        const prefsPath = path.join(profileDir, 'Preferences');
        if (fs.existsSync(prefsPath) && (!name || name === folder || !email)) {
          try {
            const prefs = JSON.parse(fs.readFileSync(prefsPath, 'utf8'));
            if (!name || name === folder) {
              name = prefs?.profile?.name || prefs?.account_info?.[0]?.full_name || name;
            }
            if (!email) {
              email =
                prefs?.account_info?.[0]?.email ||
                prefs?.google?.services?.signin?.account_id ||
                prefs?.profile?.email ||
                '';
            }
          } catch {}
        }

        if (!name) name = folder;

        // Distinct folder key for dropdown selection
        const folderKey = cand.browser === 'Chrome' ? folder : `${cand.browser}:${folder}`;

        let displayName = name;
        if (email && !name.toLowerCase().includes(email.toLowerCase())) {
          displayName = `${name} (${email})`;
        } else if (!email && name !== folder) {
          displayName = `${name} (${folder})`;
        }

        if (cand.browser !== 'Chrome') {
          displayName = `${cand.browser}: ${displayName}`;
        }

        results.push({
          browser: cand.browser,
          folder: folderKey,
          actualFolder: folder,
          userDataDir: root,
          name,
          email,
          displayName,
          cookiesPath,
          hasCookies,
        });
      }
    }

    // Sort order:
    // 1. Chrome first, then Edge, then Brave
    // 2. Profile 19, Profile 21, Default
    // 3. Profiles with cookies first
    // 4. Numeric / alphabetical
    return results.sort((a, b) => {
      if (a.browser !== b.browser) {
        if (a.browser === 'Chrome') return -1;
        if (b.browser === 'Chrome') return 1;
        if (a.browser === 'Edge') return -1;
        if (b.browser === 'Edge') return 1;
      }
      const aFold = a.actualFolder || a.folder;
      const bFold = b.actualFolder || b.folder;
      if (aFold === 'Profile 19') return -1;
      if (bFold === 'Profile 19') return 1;
      if (aFold === 'Profile 21') return -1;
      if (bFold === 'Profile 21') return 1;
      if (aFold === 'Default') return -1;
      if (bFold === 'Default') return 1;
      if (a.hasCookies && !b.hasCookies) return -1;
      if (!a.hasCookies && b.hasCookies) return 1;
      return aFold.localeCompare(bFold, undefined, { numeric: true });
    });
  }

  public findBestChromeProfile(
    target: { id?: string; name?: string; email?: string },
    preferredFolder?: string
  ): ChromeProfileInfo | null {
    const profiles = this.detectChromeProfiles();
    if (profiles.length === 0) return null;

    if (preferredFolder) {
      const pfLower = preferredFolder.toLowerCase();
      const matched = profiles.find(
        (p) =>
          p.folder.toLowerCase() === pfLower ||
          (p.actualFolder && p.actualFolder.toLowerCase() === pfLower) ||
          p.displayName.toLowerCase() === pfLower
      );
      if (matched) return matched;
    }

    const tId = (target.id || '').toLowerCase();
    const tName = (target.name || '').toLowerCase();
    const tEmail = (target.email || '').toLowerCase();

    // 1. Guaranteed mappings for workspace profiles
    if (tId.includes('boateng') || tId.includes('alfred') || tName.includes('boateng') || tName.includes('alfred')) {
      const p19 = profiles.find((p) => (p.actualFolder || p.folder) === 'Profile 19');
      if (p19) return p19;
    }

    if (tId.includes('faith') || tId.includes('hospital') || tName.includes('faith') || tName.includes('hospital')) {
      const p21 = profiles.find((p) => (p.actualFolder || p.folder) === 'Profile 21');
      if (p21) return p21;
    }

    // 2. Email exact or prefix match
    if (tEmail) {
      const emailMatch = profiles.find((p) => p.email && p.email.toLowerCase() === tEmail);
      if (emailMatch) return emailMatch;
      const emailPrefix = tEmail.split('@')[0];
      const prefixMatch = profiles.find((p) => p.email && p.email.toLowerCase().startsWith(emailPrefix));
      if (prefixMatch) return prefixMatch;
    }

    // 3. Name match
    if (tName) {
      const nameMatch = profiles.find(
        (p) =>
          (p.name && p.name.toLowerCase() === tName) ||
          (p.displayName && p.displayName.toLowerCase().includes(tName))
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

  private getWindowsMasterKey(userDataDir?: string): Buffer | null {
    const root = userDataDir || this.getChromeDataRoot();
    if (this.windowsMasterKeys.has(root)) {
      return this.windowsMasterKeys.get(root)!;
    }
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
      const resB64 = execSync(`powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "${psScript}"`, {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore'],
        timeout: 10000,
      }).trim();
      if (resB64) {
        const key = Buffer.from(resB64, 'base64');
        this.windowsMasterKeys.set(root, key);
        return key;
      }
    } catch (e) {
      console.warn(`Could not extract Windows DPAPI master key for ${root}:`, e);
    }
    return null;
  }

  public copyLockedFileWindows(src: string, dest: string): void {
    try {
      fs.copyFileSync(src, dest);
    } catch (err: any) {
      const isLocked =
        err?.code === 'EBUSY' ||
        err?.code === 'EPERM' ||
        (err?.message && (err.message.includes('busy') || err.message.includes('locked')));

      if (isLocked) {
        const escapedSrc = src.replace(/'/g, "''");
        const escapedDest = dest.replace(/'/g, "''");
        const psScript = `$in = [System.IO.File]::Open('${escapedSrc}', 'Open', 'Read', 'ReadWrite,Delete'); $out = [System.IO.File]::Create('${escapedDest}'); $in.CopyTo($out); $out.Close(); $in.Close();`;
        try {
          execSync(`powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "${psScript}"`, {
            stdio: ['pipe', 'pipe', 'ignore'],
            timeout: 10000,
          });
          return;
        } catch (psErr: any) {
          throw new Error(`Failed copying locked file via PowerShell: ${psErr?.message || psErr}`);
        }
      }
      throw err;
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
    // 1. Try sqlite3 CLI
    try {
      return execFileSync('sqlite3', [dbPath, query], {
        encoding: 'utf8',
        maxBuffer: 25 * 1024 * 1024,
      });
    } catch {}

    // 2. Try python3 / python / py
    const pyScript = `import sqlite3, sys
conn = sqlite3.connect(sys.argv[1])
cur = conn.cursor()
cur.execute(sys.argv[2])
for row in cur.fetchall():
    parts = []
    for v in row:
        if v is None:
            parts.append("")
        elif isinstance(v, (bytes, bytearray)):
            parts.append(v.hex().upper())
        else:
            parts.append(str(v))
    print("|".join(parts))
conn.close()`;

    for (const pyCmd of ['python3', 'python', 'py']) {
      try {
        return execFileSync(pyCmd, ['-c', pyScript, dbPath, query], {
          encoding: 'utf8',
          maxBuffer: 25 * 1024 * 1024,
        });
      } catch {}
    }

    // 3. On Windows: Try PowerShell with winsqlite3.dll (present natively on Windows 10/11)
    if (process.platform === 'win32') {
      try {
        const psScript = `
$ErrorActionPreference = 'Stop'
$dbPath = '${dbPath.replace(/'/g, "''")}'
$query = '${query.replace(/'/g, "''")}'

Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class WinSqliteReader {
    [DllImport("winsqlite3.dll", EntryPoint = "sqlite3_open", CharSet = CharSet.Ansi)]
    public static extern int Open(string filename, out IntPtr db);
    [DllImport("winsqlite3.dll", EntryPoint = "sqlite3_prepare_v2", CharSet = CharSet.Ansi)]
    public static extern int Prepare(IntPtr db, string zSql, int nByte, out IntPtr ppStmt, IntPtr pzTail);
    [DllImport("winsqlite3.dll", EntryPoint = "sqlite3_step")]
    public static extern int Step(IntPtr pStmt);
    [DllImport("winsqlite3.dll", EntryPoint = "sqlite3_column_text")]
    public static extern IntPtr ColumnText(IntPtr pStmt, int iCol);
    [DllImport("winsqlite3.dll", EntryPoint = "sqlite3_column_blob")]
    public static extern IntPtr ColumnBlob(IntPtr pStmt, int iCol);
    [DllImport("winsqlite3.dll", EntryPoint = "sqlite3_column_bytes")]
    public static extern int ColumnBytes(IntPtr pStmt, int iCol);
    [DllImport("winsqlite3.dll", EntryPoint = "sqlite3_finalize")]
    public static extern int Finalize(IntPtr pStmt);
    [DllImport("winsqlite3.dll", EntryPoint = "sqlite3_close")]
    public static extern int Close(IntPtr db);
}
"@ -ErrorAction SilentlyContinue

$db = [IntPtr]::Zero
if ([WinSqliteReader]::Open($dbPath, [ref]$db) -eq 0) {
    $stmt = [IntPtr]::Zero
    if ([WinSqliteReader]::Prepare($db, $query, -1, [ref]$stmt, [IntPtr]::Zero) -eq 0) {
        while ([WinSqliteReader]::Step($stmt) -eq 100) {
            $h = [Marshal]::PtrToStringAnsi([WinSqliteReader]::ColumnText($stmt, 0))
            $n = [Marshal]::PtrToStringAnsi([WinSqliteReader]::ColumnText($stmt, 1))
            $p = [Marshal]::PtrToStringAnsi([WinSqliteReader]::ColumnText($stmt, 2))
            $s = [Marshal]::PtrToStringAnsi([WinSqliteReader]::ColumnText($stmt, 3))
            $o = [Marshal]::PtrToStringAnsi([WinSqliteReader]::ColumnText($stmt, 4))
            $e = [Marshal]::PtrToStringAnsi([WinSqliteReader]::ColumnText($stmt, 5))
            $ss = [Marshal]::PtrToStringAnsi([WinSqliteReader]::ColumnText($stmt, 6))
            $len = [WinSqliteReader]::ColumnBytes($stmt, 7)
            $hex = ""
            if ($len -gt 0) {
                $ptr = [WinSqliteReader]::ColumnBlob($stmt, 7)
                $b = New-Object byte[] $len
                [Marshal]::Copy($ptr, $b, 0, $len)
                $hex = [BitConverter]::ToString($b) -replace '-'
            }
            $v = [Marshal]::PtrToStringAnsi([WinSqliteReader]::ColumnText($stmt, 8))
            Write-Output "$h|$n|$p|$s|$o|$e|$ss|$hex|$v"
        }
        [WinSqliteReader]::Finalize($stmt) | Out-Null
    }
    [WinSqliteReader]::Close($db) | Out-Null
}
`;
        const res = execSync(`powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "${psScript.replace(/\n/g, ' ')}"`, {
          encoding: 'utf8',
          maxBuffer: 25 * 1024 * 1024,
          timeout: 15000,
        });
        if (res && res.trim().length > 0) {
          return res;
        }
      } catch (psErr) {
        console.warn('PowerShell winsqlite3 query notice:', psErr);
      }
    }

    return '';
  }

  public async syncCookiesToSession(
    sess: Session,
    chromeProfileFolder?: string,
    targetProfile?: { id?: string; name?: string; email?: string }
  ): Promise<SyncCookiesResult> {
    const matchedProfile = this.findBestChromeProfile(targetProfile || {}, chromeProfileFolder);
    if (!matchedProfile) {
      return {
        success: false,
        count: 0,
        message: 'No Chrome or Edge browser profiles found on this machine.',
      };
    }

    if (!fs.existsSync(matchedProfile.cookiesPath)) {
      return {
        success: false,
        count: 0,
        chromeProfile: matchedProfile,
        message: `No active cookie database found at "${matchedProfile.cookiesPath}". Please open the browser once to initialize.`,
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
          chromeProfile: matchedProfile,
          message: 'Could not retrieve Chrome Safe Storage key from macOS Keychain.',
        };
      }
      macKey = crypto.pbkdf2Sync(pass, 'saltysalt', 1003, 16, 'sha1');
    } else if (process.platform === 'win32') {
      winMasterKey = this.getWindowsMasterKey(matchedProfile.userDataDir);
    }

    // Safely copy the SQLite database and WAL to a temporary location to prevent file locks
    const tempDir = os.tmpdir();
    const tempBase = `akb_chrome_cookies_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const tempDbPath = path.join(tempDir, `${tempBase}.db`);

    try {
      if (process.platform === 'win32') {
        this.copyLockedFileWindows(matchedProfile.cookiesPath, tempDbPath);
        if (fs.existsSync(`${matchedProfile.cookiesPath}-wal`)) {
          try {
            this.copyLockedFileWindows(`${matchedProfile.cookiesPath}-wal`, `${tempDbPath}-wal`);
          } catch {}
        }
        if (fs.existsSync(`${matchedProfile.cookiesPath}-shm`)) {
          try {
            this.copyLockedFileWindows(`${matchedProfile.cookiesPath}-shm`, `${tempDbPath}-shm`);
          } catch {}
        }
      } else {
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
      }
    } catch (e) {
      return {
        success: false,
        count: 0,
        chromeProfile: matchedProfile,
        message: `Failed copying cookies file: ${(e as any)?.message || e}`,
      };
    }

    let importedCount = 0;

    try {
      // Query Google, YouTube, Canva and Google Auth session cookies
      const query = `SELECT host_key, name, path, is_secure, is_httponly, expires_utc, samesite, hex(encrypted_value), value FROM cookies WHERE host_key LIKE '%.google.com' OR host_key LIKE '%.youtube.com' OR host_key LIKE '%.canva.com' OR host_key LIKE '%google.com' OR host_key LIKE '%youtube.com' OR host_key LIKE '%canva.com' OR host_key LIKE '%googleusercontent.com';`;
      const stdout = this.queryCookiesDb(tempDbPath, query);

      if (!stdout || stdout.trim().length === 0) {
        return {
          success: false,
          count: 0,
          chromeProfile: matchedProfile,
          message: `No active Google/YouTube/Canva session cookies found in ${matchedProfile.displayName || matchedProfile.folder}.`,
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

        // SameSite: None (no_restriction) requires secure: true in Electron/Chromium
        if (sameSite === 'no_restriction' && !isSecure) {
          sameSite = 'unspecified';
        }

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

      if (importedCount > 0) {
        console.log(
          `[ChromeSessionSync] Successfully imported ${importedCount} cookies from ${matchedProfile.browser} ${matchedProfile.actualFolder || matchedProfile.folder} (${matchedProfile.displayName})`
        );
        return {
          success: true,
          count: importedCount,
          chromeProfile: matchedProfile,
          message: `Synced ${importedCount} session cookies from ${matchedProfile.displayName || matchedProfile.folder}`,
        };
      } else {
        return {
          success: false,
          count: 0,
          chromeProfile: matchedProfile,
          message: `No active Google/YouTube/Canva session cookies found in ${matchedProfile.displayName || matchedProfile.folder}. Please sign in to Google in your browser first.`,
        };
      }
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
