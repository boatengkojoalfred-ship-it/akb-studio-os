process.env.PATH = `/usr/local/bin:/opt/homebrew/bin:${process.env.HOME || ""}/Library/Android/sdk/platform-tools:${process.env.PATH || ""}`;
import {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  systemPreferences,
  globalShortcut,
  powerMonitor,
  protocol,
  net,
  session,
  shell,
  desktopCapturer,
  nativeImage,
  clipboard,
  Notification,
} from 'electron';
import * as path from 'path';
import * as url from 'url';
import * as fs from 'fs';
import * as os from 'os';
import * as nodeNet from 'node:net';
import { Readable } from 'stream';
import { spawn, execFile, execFileSync } from 'child_process';
import { promisify } from 'util';
import { AppStore } from './store';
import { ProfileManager, getModernUserAgent } from './profile-manager';
import { ViewsManager } from './views-manager';
import { VideoDownloader } from './downloader';
import { globalAdBlocker } from './adblocker';
import { globalBrowserImporter } from './browser-importer';
import { globalChromeSessionSync } from './chrome-session-sync';
import { createStudioTouchBar } from './touchbar';
import { AppSettings, ViewBounds, SocialPlatformId, SocialAccount, Bookmark } from './types';

// Optimize hardware, codec playback, and remove AutomationControlled flag so Google Sign-In accepts login
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling');
app.commandLine.appendSwitch('enable-features', 'WebAuthenticationCableV2');
app.commandLine.appendSwitch('disable-blink-features', 'AutomationControlled');

// Set global modern User-Agent fallback matching process.versions.chrome
app.userAgentFallback = getModernUserAgent();

// Register custom protocols for local avatars and local video/audio streaming
protocol.registerSchemesAsPrivileged([
  { scheme: 'akb-avatar', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'akb-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true } },
]);

let mainWindow: BrowserWindow | null = null;
let store: AppStore;
let profileManager: ProfileManager;
let viewsManager: ViewsManager;
let videoDownloader: VideoDownloader;

type ScrcpyAudioMode = 'output' | 'voice-call' | 'mute';
type ScrcpyAudioPolicy = 'normal' | 'default' | 'no-audio';

interface ScrcpyWindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const execFileAsync = promisify(execFile);
const spawnEnv = () => ({ ...process.env, PATH: `/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:${process.env.PATH || ''}` });
const execEnv = { cwd: os.homedir(), env: spawnEnv() };

let scrcpyAudioMode: ScrcpyAudioMode = 'output';
let scrcpyAudioPolicy: ScrcpyAudioPolicy = 'normal';
let scrcpyVoiceFallback = false;
let scrcpyStatusNote = '';
let scrcpyStageActive = false;
let scrcpyLocked = false;
let androidDeviceResolution = { width: 1080, height: 2460 };
let androidMirrorError = '';
const lastChatNotificationSignature = new Map<string, number>();

const messagingPermissionHosts = new Set([
  'web.whatsapp.com',
  'messenger.com',
  'facebook.com',
  'instagram.com',
]);

const studioAllowedPermissions = [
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

const messagingPermissions = new Set(['notifications', 'media', 'microphone', 'camera']);

function isMessagingUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    return messagingPermissionHosts.has(host) || host.endsWith('.facebook.com') || host.endsWith('.instagram.com');
  } catch {
    return false;
  }
}

function partitionNameForWebContents(wc: Electron.WebContents): string {
  try {
    return ((wc.session as any)?.partition as string) || '';
  } catch {
    return '';
  }
}

function accountIdFromPartition(partition: string): string | null {
  const match = partition.match(/^persist:social[-_](.+)$/);
  return match ? match[1] : null;
}

function normalizeSocialAccountId(rawId: string | null | undefined): string | null {
  if (!rawId) return null;
  const trimmed = String(rawId).trim();
  if (!trimmed) return null;
  return trimmed.replace(/^(?:persist:)?social[-_]/, '');
}

function resolveSocialAccountForWebContents(wc: Electron.WebContents): SocialAccount | null {
  if (!store || !wc || wc.isDestroyed()) return null;
  const accounts = store.getSocialAccounts();
  const hostWc = (wc as any).hostWebContents as Electron.WebContents | undefined;
  const candidates = hostWc && !hostWc.isDestroyed() ? [wc, hostWc] : [wc];

  for (const candidate of candidates) {
    const rawPartition = partitionNameForWebContents(candidate);
    const accountId = accountIdFromPartition(rawPartition);
    if (accountId) {
      const normalized = normalizeSocialAccountId(accountId);
      const byId = accounts.find(
        (item) => item.id === accountId || (normalized && normalizeSocialAccountId(item.id) === normalized)
      );
      if (byId) return byId;
    }
  }

  const url = wc.isDestroyed() ? '' : wc.getURL();
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    if (host.includes('whatsapp')) return accounts.find((item) => item.platformId === 'whatsapp') || null;
    if (host.includes('messenger')) return accounts.find((item) => item.platformId === 'messenger') || null;
    if (host.includes('facebook')) return accounts.find((item) => item.platformId === 'facebook') || null;
  } catch {}
  return null;
}

function updateDockBadge(): void {
  try {
    if (!store) return;
    const total = store
      .getSocialAccounts()
      .reduce((sum, account) => sum + Math.max(0, Number(account.unreadCount) || 0), 0);
    app.setBadgeCount(total);
  } catch {
    app.setBadgeCount(0);
  }
}

function updateSocialUnread(accountId: string | null, unreadCount: number, title?: string): void {
  if (!accountId || !store) return;
  const account = store.getSocialAccounts().find((item) => item.id === accountId);
  if (!account) return;
  const count = Math.max(0, Number(unreadCount) || 0);
  store.updateSocialAccount(accountId, { unreadCount: count });
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('social-unread-updated', {
      accountId,
      unreadCount: count,
      title: title || account.name,
    });
  }
  updateDockBadge();
}

function focusChatAccount(accountId: string | null): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (process.platform === 'darwin') {
    app.focus({ steal: true });
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (accountId) {
    viewsManager.activateSocialAccount(accountId);
    mainWindow.webContents.send('focus-account', { accountId });
  }
}

function emitChatNotification(payload: {
  accountId: string | null;
  accountName: string;
  sender: string;
  text: string;
  timestamp: number;
  url?: string;
}): void {
  if (!payload.text && !payload.sender) return;
  const signature = `${payload.accountId || 'none'}|${payload.sender}|${payload.text}`.slice(0, 300);
  const now = Date.now();
  const previous = lastChatNotificationSignature.get(signature) || 0;
  if (now - previous < 15000) return;
  lastChatNotificationSignature.set(signature, now);
  for (const [key, time] of lastChatNotificationSignature) {
    if (now - time > 120000) lastChatNotificationSignature.delete(key);
  }

  const title = payload.sender || payload.accountName || 'Chat';
  const body = payload.text || `New message in ${payload.accountName}`;
  const notification = new Notification({
    title,
    body,
    subtitle: payload.accountName,
    silent: false,
  });
  notification.on('click', () => {
    const activeSocialAccountId = viewsManager?.getActiveSocialAccountId?.() ?? null;
    console.log('[NotifyClick]', {
      accountId: payload.accountId,
      activeSocialAccountId,
    });
    focusChatAccount(payload.accountId);
  });
  notification.show();

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('chat-notification-popup', {
      ...payload,
      title,
      body,
    });
  }
}

function sendScrcpyStatus(note: string): void {
  scrcpyStatusNote = note;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('scrcpy-status-updated', {
      note,
      mode: scrcpyAudioMode,
      fallback: scrcpyVoiceFallback,
    });
  }
}



async function injectChatObserver(wc: Electron.WebContents, accountId: string, platformLabel: string): Promise<void> {
  const script = `
    (() => {
      if (window.__akbChatObserver) return;
      window.__akbChatObserver = true;
      const emit = (payload) => {
        try {
          console.debug('__AKB_CHAT_NOTIF__:' + JSON.stringify(payload));
        } catch (e) {}
      };
      const parseCount = () => {
        const titleMatch = document.title.match(/\\((\\d+)\\)/);
        if (titleMatch) return parseInt(titleMatch[1], 10);
        let total = 0;
        const nodes = document.querySelectorAll('[aria-label*="unread" i], [data-testid*="unread" i], [aria-label*="message" i]');
        nodes.forEach((el) => {
          const text = (el.textContent || '').trim();
          const m = text.match(/\\b(\\d{1,4})\\b/);
          if (m) total += parseInt(m[1], 10);
        });
        return total;
      };
      const guessBody = () => {
        const candidates = document.querySelectorAll('[role="row"], [role="listitem"], [aria-label*="unread" i], [data-testid*="cell"]');
        for (const node of candidates) {
          const text = (node.textContent || '').replace(/\\s+/g, ' ').trim();
          if (text.length > 2 && text.length < 280) return text;
        }
        return '';
      };
      const NativeNotification = window.Notification;
      if (NativeNotification) {
        function WrappedNotification(title, options) {
          let body = '';
          if (options && typeof options === 'object') body = options.body || '';
          else if (typeof options === 'string') body = options;
          emit({
            type: 'notification',
            accountId: ${JSON.stringify(accountId)},
            accountUrl: window.location.href,
            sender: String(title || ${JSON.stringify(platformLabel)}),
            text: String(body || guessBody() || '').slice(0, 400),
            timestamp: Date.now()
          });
          return {
            close() {},
            addEventListener() {},
            removeEventListener() {}
          };
        }
        WrappedNotification.prototype = NativeNotification.prototype;
        Object.assign(WrappedNotification, NativeNotification);
        window.Notification = WrappedNotification;
      }

      let lastCount = parseCount();
      emit({
        type: 'unread',
        accountId: ${JSON.stringify(accountId)},
        accountUrl: window.location.href,
        count: lastCount,
        title: document.title,
        timestamp: Date.now()
      });
      const report = () => {
        const count = parseCount();
        if (count !== lastCount) {
          const increased = count > lastCount;
          lastCount = count;
          emit({
            type: 'unread',
            accountId: ${JSON.stringify(accountId)},
            accountUrl: window.location.href,
            count,
            title: document.title,
            timestamp: Date.now()
          });
          if (increased) {
            emit({
              type: 'notification',
              accountId: ${JSON.stringify(accountId)},
              accountUrl: window.location.href,
              sender: ${JSON.stringify(platformLabel)},
              text: guessBody() || ('New message (' + count + ' unread)'),
              timestamp: Date.now()
            });
          }
        }
      };
      setInterval(report, 1500);
      const observer = new MutationObserver(report);
      observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['title', 'aria-label', 'data-testid']
      });
      document.addEventListener('visibilitychange', report);
    })();
  `;
  try {
    await wc.executeJavaScript(script);
  } catch (err) {
    console.warn('chat observer notice:', err);
  }
}

async function findExecutable(command: string, candidates: string[]): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync('which', [command], { timeout: 4000, ...execEnv });
    const found = stdout.trim();
    if (found) return found;
  } catch {}
  for (const candidate of candidates) {
    try {
      await fs.promises.access(candidate);
      return candidate;
    } catch {}
  }
  return null;
}

async function resolveAdbSerial(): Promise<string | null> {
  const adb = await findExecutable('adb', ['/opt/homebrew/bin/adb', '/usr/local/bin/adb', '/usr/bin/adb']);
  if (adb) await autoConnectWirelessAdb(adb, execEnv.env as NodeJS.ProcessEnv);
  if (!adb) return null;
  try {
    const { stdout } = await execFileAsync(adb, ['devices'], { timeout: 5000, ...execEnv });
    const serials = stdout
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.includes('\tdevice'))
      .map((line) => line.split('\t')[0].trim())
      .filter(Boolean);
    if (!serials.length) return null;
    return serials.find((serial) => serial.includes('_adb-tls-connect._tcp')) || serials[0];
  } catch {
    return null;
  }
}

async function ensureAdbDevice(): Promise<string | null> {
  const adbForAuto = await findExecutable("adb", ["/usr/local/bin/adb", "/opt/homebrew/bin/adb", "/usr/bin/adb"]);
  if (adbForAuto) await autoConnectWirelessAdb(adbForAuto, spawnEnv() as NodeJS.ProcessEnv);
  const existing = await resolveAdbSerial();
  if (existing) return existing;

  const adb = await findExecutable('adb', ['/opt/homebrew/bin/adb', '/usr/local/bin/adb', '/usr/bin/adb']);
  if (!adb) return null;

  try {
    const { stdout } = await execFileAsync(adb, ['mdns', 'services'], { timeout: 7000, ...execEnv });
    const line = stdout
      .split('\n')
      .find((entry) => entry.includes('_adb-tls-connect._tcp'));
    if (!line) return null;

    const parts = line.trim().split(/\s+/);
    let endpoint = parts.find((part) => /^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(part));
    if (!endpoint) {
      const ip = parts.find((part) => /^\d{1,3}(\.\d{1,3}){3}$/.test(part));
      const port = parts.find((part) => /^\d+$/.test(part) && Number(part) > 0);
      if (ip && port) endpoint = `${ip}:${port}`;
    }
    if (!endpoint) return null;

    await execFileAsync(adb, ['connect', endpoint], { timeout: 8000, ...execEnv });
    return await resolveAdbSerial();
  } catch {
    return null;
  }
}

async function refreshAndroidDeviceResolution(serialArg?: string): Promise<void> {
  const serial = serialArg || await ensureAdbDevice();
  if (!serial) return;
  const adb = await findExecutable('adb', ['/opt/homebrew/bin/adb', '/usr/local/bin/adb', '/usr/bin/adb']);
  if (!adb) return;
  try {
    const { stdout } = await execFileAsync(adb, ['-s', serial, 'shell', 'wm', 'size'], { timeout: 6000, ...execEnv });
    const match = stdout.match(/(\d{2,5})[xX](\d{2,5})/);
    if (!match) return;
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (width > 0 && height > 0) androidDeviceResolution = { width, height };
  } catch {}
}

// External scrcpy window positioning removed: mirror renders in-app canvas.

function shouldShowScrcpy(): boolean {
  if (scrcpyLocked || !scrcpyStageActive) return false;
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized()) return false;
  return mainWindow.isFocused();
}

async function ensureAndroidScreenOff(): Promise<void> {
  const serial = await ensureAdbDevice();
  if (!serial) return;
  const adb = await findExecutable('adb', ['/opt/homebrew/bin/adb', '/usr/local/bin/adb', '/usr/bin/adb']);
  if (!adb) return;
  try {
    await execFileAsync(adb, ['-s', serial, 'shell', 'settings', 'put', 'global', 'stay_on_while_plugged_in', '7'], { timeout: 5000, ...execEnv });
    await execFileAsync(adb, ['-s', serial, 'shell', 'settings', 'put', 'system', 'screen_brightness', '0'], { timeout: 5000, ...execEnv });
    await execFileAsync(adb, ['-s', serial, 'shell', 'input', 'keyevent', '223'], { timeout: 5000, ...execEnv });
  } catch {}
}

// ── Native scrcpy mirror (fast, external window snapped to AKB viewport) ───
let scrcpyProcess: ReturnType<typeof spawn> | null = null;
let scrcpyWindowSyncTimer: NodeJS.Timeout | null = null;
let androidMirrorShell: ReturnType<typeof spawn> | null = null;
let scrcpyLastBounds: ScrcpyWindowBounds | null = null;
let scrcpyPid: number | null = null;
let scrcpyLaunchedAt = 0;
let scrcpyHelpCache: string | null = null;
let scrcpyBorderless = false;
let scrcpyWasActiveBeforeMinimize = false;

function sendAndroidMirrorError(message: string): void {
  androidMirrorError = message;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('android-mirror-error', message);
}

async function ensureAndroidMirrorShell(adb: string, serial: string): Promise<void> {
  if (androidMirrorShell && !androidMirrorShell.killed) return;
  androidMirrorShell = spawn(adb, ['-s', serial, 'shell'], { stdio: ['pipe', 'ignore', 'ignore'], cwd: os.homedir(), env: spawnEnv() });
  androidMirrorShell.on('close', () => { if (androidMirrorShell && androidMirrorShell.killed) androidMirrorShell = null; });
}

async function runAndroidInput(command: string): Promise<{ success: boolean; message: string }> {
  const adb = await findExecutable('adb', ['/opt/homebrew/bin/adb', '/usr/local/bin/adb', '/usr/bin/adb']);
  if (!adb) return { success: false, message: 'adb not found.' };
  const serial = await ensureAdbDevice();
  if (!serial) return { success: false, message: 'No Android device found.' };
  await ensureAndroidMirrorShell(adb, serial);
  if (androidMirrorShell?.stdin?.writable) {
    try { androidMirrorShell.stdin.write(command + '\n'); return { success: true, message: '' }; } catch {}
  }
  return runAdbCommand(['-s', serial, 'shell', ...command.split(' ')]);
}

async function getLiveAndroidViewportScreenBounds(): Promise<ScrcpyWindowBounds | null> {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  try {
    const rect = await mainWindow.webContents.executeJavaScript(`(() => { const el = document.querySelector('[data-akb-scrcpy-viewport]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`, true);
    if (!rect || rect.width < 120 || rect.height < 120) return null;
    const contentBounds = mainWindow.getContentBounds();
    const phoneH = Math.min(510, Math.max(360, Math.floor(Number(rect.height) - 24)));
    const phoneW = Math.max(120, Math.round(phoneH * (9 / 20.5)));
    const x = Math.round(contentBounds.x + Number(rect.x) + (Number(rect.width) - phoneW) / 2);
    const y = Math.round(contentBounds.y + Number(rect.y) + 12);
    return { x, y, width: phoneW, height: phoneH };
  } catch { return null; }
}

function fallbackScrcpyBounds(): ScrcpyWindowBounds {
  const wb = mainWindow && !mainWindow.isDestroyed() ? mainWindow.getBounds() : { x: 80, y: 80, width: 1400, height: 900 };
  return { x: Math.round(wb.x + 380), y: Math.round(wb.y + 470), width: 230, height: 500 };
}

async function resolveScrcpyBounds(): Promise<ScrcpyWindowBounds> {
  return (await getLiveAndroidViewportScreenBounds()) || fallbackScrcpyBounds();
}

function scrcpyWindowVisible(): boolean {
  if (!scrcpyStageActive || !scrcpyProcess) return false;
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized()) return false;
  return true;
}

async function applyScrcpyWindowPosition(bounds: ScrcpyWindowBounds, _pid = scrcpyPid): Promise<void> {
  scrcpyLastBounds = bounds;
  // Intentionally no-op: SDL2 scrcpy CLI windows do not expose reliable AX/System Events controls.
  // Position is enforced by spawning/restarting scrcpy with exact --window-x/y/width/height.
}

async function syncScrcpyWindow(): Promise<void> {
  if (!scrcpyProcess) return;
  if (!scrcpyWindowVisible()) {
    // Hide by stopping; restart on show is handled by setScrcpyVisible/startAndroidMirror.
    return;
  }
}
function startScrcpyWindowSync(): void {
  if (scrcpyWindowSyncTimer) clearInterval(scrcpyWindowSyncTimer);
  scrcpyWindowSyncTimer = setInterval(() => { void syncScrcpyWindow(); }, 1500);
}

function stopScrcpyWindowSync(): void {
  if (scrcpyWindowSyncTimer) clearInterval(scrcpyWindowSyncTimer);
  scrcpyWindowSyncTimer = null;
}

function stopAndroidMirror(): void {
  scrcpyStageActive = false;
  stopScrcpyWindowSync();
  if (scrcpyProcess) { (scrcpyProcess as any).__akbIntentionalStop = true; try { scrcpyProcess.kill('SIGTERM'); } catch {} scrcpyProcess = null; scrcpyPid = null; }
  if (androidMirrorShell) { (androidMirrorShell as any).__akbIntentionalStop = true; try { androidMirrorShell.kill('SIGTERM'); } catch {} androidMirrorShell = null; }
}

async function getScrcpyHelp(scrcpy: string): Promise<string> {
  if (scrcpyHelpCache !== null) return scrcpyHelpCache;
  try {
    const { stdout, stderr } = await execFileAsync(scrcpy, ['--help'], { timeout: 4000, ...execEnv });
    scrcpyHelpCache = `${stdout || ''}
${stderr || ''}`;
  } catch (e: any) {
    scrcpyHelpCache = `${e?.stdout || ''}
${e?.stderr || ''}`;
  }
  return scrcpyHelpCache;
}


async function autoConnectWirelessAdb(adbBin: string, execEnv: NodeJS.ProcessEnv): Promise<void> {
  const { execFile } = require("child_process");
  const run = (args: string[]) => new Promise<string>((resolve) => {
    execFile(adbBin, args, { env: execEnv, timeout: 4000 }, (_err: any, stdout: string) => resolve(stdout || ""));
  });
  const devs = await run(["devices"]);
  if (/\tdevice\b/.test(devs)) return;
  const mdns = await run(["mdns", "services"]);
  const match = mdns.match(/(\d+\.\d+\.\d+\.\d+:\d+)/);
  if (match) {
    await run(["connect", match[1]]);
    return;
  }
  await run(["connect", "192.168.137.106:5555"]);
}


let akbCallPollTimer: NodeJS.Timeout | null = null;
let akbLastCallState = 0;
function startAndroidCallRingWatcher(adbBin: string, serial: string) {
  if (akbCallPollTimer) clearInterval(akbCallPollTimer);
  const { execFile } = require("child_process");
  akbCallPollTimer = setInterval(() => {
    if (!scrcpyStageActive) return;
    execFile(adbBin, ["-s", serial, "shell", "dumpsys", "telephony.registry"], { env: spawnEnv(), timeout: 2500 }, (_e: any, out: string) => {
      const m = (out || "").match(/mCallState=(\d)/);
      const state = m ? Number(m[1]) : 0;
      if (state === 1) {
        execFile("/usr/bin/afplay", ["/System/Library/Sounds/Glass.aiff"], () => {});
        if (akbLastCallState !== 1 && mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.show();
        }
      }
      akbLastCallState = state;
    });
  }, 2000);
}

async function startAndroidMirror(options?: { viewportBounds?: ScrcpyWindowBounds | null; borderless?: boolean }): Promise<{ launched: boolean; message: string; pid?: number }> {
  const adb = await findExecutable('adb', ['/opt/homebrew/bin/adb', '/usr/local/bin/adb', '/usr/bin/adb']);
  if (!adb) return { launched: false, message: 'adb not found. Install Android Platform Tools.' };
  const scrcpy = await findExecutable('scrcpy', ['/opt/homebrew/bin/scrcpy', '/usr/local/bin/scrcpy', '/usr/bin/scrcpy']);
  if (!scrcpy) return { launched: false, message: 'scrcpy not found. Install with: brew install scrcpy' };
  const serial = await ensureAdbDevice();
  if (!serial) return { launched: false, message: 'No Android device found. Enable Wireless Debugging and connect ADB.' };

  stopAndroidMirror();
  scrcpyStageActive = true;
  scrcpyBorderless = typeof options?.borderless === 'boolean' ? options.borderless : false;
  sendAndroidMirrorError('');
  const bounds = (options?.viewportBounds && options.viewportBounds.width > 0) ? options.viewportBounds : await resolveScrcpyBounds();
  scrcpyLastBounds = bounds;
  const help = await getScrcpyHelp(scrcpy);

  const args = ['--window-title', 'AKB_STUDIO_ANDROID', '--stay-awake'];
  if (help.includes('--window-x')) args.push('--window-x', String(Math.round(bounds.x)));
  if (help.includes('--window-y')) args.push('--window-y', String(Math.round(bounds.y)));
  if (help.includes('--window-width')) args.push('--window-width', String(Math.round(bounds.width)));
  if (help.includes('--window-height')) args.push('--window-height', String(Math.round(bounds.height)));
  if (scrcpyBorderless && help.includes('--window-borderless')) args.push('--window-borderless');
  if (help.includes('--always-on-top')) args.push('--always-on-top');
  if (scrcpyAudioMode === 'mute' && help.includes('--no-audio')) args.push('--no-audio'); else if (help.includes('--audio-codec')) args.push('--audio-codec=aac');
  if (help.includes('--max-size')) args.push('--max-size=1024');
  if (help.includes('--video-bit-rate')) args.push('--video-bit-rate=4M');
  if (help.includes('--max-fps')) args.push('--max-fps=30');
  if (help.includes('--render-driver')) args.push('--render-driver=opengl');

  const child = spawn(scrcpy, ["-s", serial, ...args], { stdio: ['ignore', 'pipe', 'pipe'], cwd: os.homedir(), env: { ...spawnEnv(), ADB: adb } });
  scrcpyProcess = child;
  scrcpyPid = child.pid || null;
  scrcpyLaunchedAt = Date.now();
  startAndroidCallRingWatcher(adb, serial);
  let stderr = '';
  child.stderr?.on('data', (d: Buffer) => { const chunk = d.toString(); stderr += chunk; if (stderr.length > 4000) stderr = stderr.slice(-4000); });
  child.on('close', (code) => { if (scrcpyStageActive && !(child as any).__akbIntentionalStop && code !== 0 && code !== null) { setTimeout(() => { if (scrcpyStageActive) void startAndroidMirror({ viewportBounds: scrcpyLastBounds, borderless: scrcpyBorderless }); }, 1500); }
    if (scrcpyProcess === child) { scrcpyProcess = null; scrcpyPid = null; }
    stopScrcpyWindowSync();
    if (!(child as any).__akbIntentionalStop && scrcpyStageActive) {
      const msg = `scrcpy exited (${code}): ${stderr.trim().slice(-300) || 'no stderr'}`;
      sendAndroidMirrorError(msg);
      sendScrcpyStatus(msg);
    }
  });

  await ensureAndroidMirrorShell(adb, serial);
  sendScrcpyStatus('Native scrcpy mirror launched.');
  return { launched: true, message: 'Native scrcpy mirror launched.', pid: child.pid || undefined };
}

async function snapScrcpyToLiveViewport(): Promise<void> {
  const bounds = await resolveScrcpyBounds();
  scrcpyLastBounds = bounds;
  if (scrcpyProcess) {
    (scrcpyProcess as any).__akbIntentionalStop = true;
    try { scrcpyProcess.kill('SIGTERM'); } catch {}
    scrcpyProcess = null; scrcpyPid = null;
    await new Promise(r => setTimeout(r, 150));
  }
  if (scrcpyStageActive) await startAndroidMirror({ viewportBounds: bounds, borderless: scrcpyBorderless });
}

async function setScrcpyVisible(visible: boolean): Promise<void> {
  if (visible) {
    scrcpyStageActive = true;
    if (!scrcpyProcess) await startAndroidMirror();
  } else {
    if (Date.now() - scrcpyLaunchedAt < 3000) return;
    scrcpyStageActive = false;
    if (scrcpyProcess) { (scrcpyProcess as any).__akbIntentionalStop = true; try { scrcpyProcess.kill('SIGTERM'); } catch {} scrcpyProcess = null; scrcpyPid = null; }
    stopScrcpyWindowSync();
  }
}

async function setScrcpyLocked(locked: boolean): Promise<void> {
  scrcpyLocked = Boolean(locked);
  if (locked) await setScrcpyVisible(false);
  else if (scrcpyStageActive) await setScrcpyVisible(true);
}

async function startScrcpyProcess(options?: { audioPolicy?: ScrcpyAudioPolicy; retryCount?: number; viewportBounds?: ScrcpyWindowBounds | null; borderless?: boolean }): Promise<{ launched: boolean; pid?: number; message: string }> {
  const res = await startAndroidMirror({ viewportBounds: options?.viewportBounds || null, borderless: options?.borderless });
  return { launched: res.launched, pid: res.pid, message: res.message };
}


async function runAdbCommand(args: string[]): Promise<{ success: boolean; message: string }> {
  const adb = await findExecutable('adb', ['/opt/homebrew/bin/adb', '/usr/local/bin/adb', '/usr/bin/adb']);
  if (!adb) return { success: false, message: 'adb not found.' };
  try {
    const { stdout } = await execFileAsync(adb, args, { timeout: 6000, ...execEnv });
    return { success: true, message: stdout.trim() || 'OK' };
  } catch (err: any) {
    return { success: false, message: err?.message || 'adb command failed.' };
  }
}

async function captureAndroidScreenshot(): Promise<{ success: boolean; message: string }> {
  const adb = await findExecutable('adb', ['/opt/homebrew/bin/adb', '/usr/local/bin/adb', '/usr/bin/adb']);
  if (!adb) return { success: false, message: 'adb not found.' };
  const serial = await resolveAdbSerial();
  const target = path.join(app.getPath('pictures'), `akb-studio-android-${Date.now()}.png`);
  return new Promise((resolve) => {
    const args = [...(serial ? ['-s', serial] : []), 'exec-out', 'screencap', '-p'];
    const child = spawn(adb, args, { stdio: ['ignore', 'pipe', 'pipe'], cwd: os.homedir(), env: { ...process.env, PATH: `/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:${process.env.PATH || ''}` } });
    const chunks: Buffer[] = [];
    let error = '';
    child.stdout?.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr?.on('data', (chunk: Buffer) => { error += chunk.toString(); });
    child.on('error', (err: Error) => resolve({ success: false, message: err.message }));
    child.on('close', (code: number | null) => {
      if (code !== 0) {
        resolve({ success: false, message: error.slice(-200) || `screencap exited (${code})` });
        return;
      }
      try {
        fs.writeFileSync(target, Buffer.concat(chunks));
        shell.showItemInFolder(target);
        resolve({ success: true, message: `Screenshot saved: ${target}` });
      } catch (err: any) {
        resolve({ success: false, message: err?.message || 'Could not save screenshot.' });
      }
    });
  });
}

app.on('web-contents-created', (_event, wc) => {
  const partition = partitionNameForWebContents(wc);
  if (!partition.startsWith('persist:profile-') && !partition.startsWith('persist:social-')) return;

  wc.session.setPermissionRequestHandler((requestingContents, permission, callback) => {
    if (isMessagingUrl(requestingContents.getURL()) && messagingPermissions.has(permission)) {
      callback(true);
      return;
    }
    callback(studioAllowedPermissions.includes(permission));
  });

  wc.session.setPermissionCheckHandler((requestingContents, permission) => {
    if (isMessagingUrl(requestingContents?.getURL() || '') && messagingPermissions.has(permission)) return true;
    return studioAllowedPermissions.includes(permission);
  });

  wc.on('did-finish-load', () => {
    if (wc.isDestroyed()) return;
    const currentUrl = wc.getURL();
    if (!/web\.whatsapp\.com|messenger\.com|facebook\.com/.test(currentUrl)) return;
    const account = resolveSocialAccountForWebContents(wc);
    if (!account) return;
    void injectChatObserver(wc, account.id, account.name);
  });

  wc.on('console-message', (_event, _level, message) => {
    if (!message.startsWith('__AKB_CHAT_NOTIF__:')) return;
    try {
      const payload = JSON.parse(message.slice('__AKB_CHAT_NOTIF__:'.length));
      const account = resolveSocialAccountForWebContents(wc);
      const accountId = account?.id || payload.accountId || null;
      const accountName = account?.name || 'Chat';
      if (payload.type === 'unread') {
        updateSocialUnread(accountId, Number(payload.count) || 0, payload.title);
        return;
      }
      if (payload.type === 'notification') {
        updateSocialUnread(accountId, Math.max(1, Number(payload.count) || 1), payload.title);
        emitChatNotification({
          accountId,
          accountName,
          sender: String(payload.sender || accountName),
          text: String(payload.text || ''),
          timestamp: Number(payload.timestamp) || Date.now(),
          url: String(payload.accountUrl || wc.getURL() || ''),
        });
      }
    } catch {}
  });
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1024,
    minHeight: 700,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 16 },
    backgroundColor: '#061311',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  store = new AppStore();
  profileManager = new ProfileManager(store);
  viewsManager = new ViewsManager(mainWindow, profileManager, store);
  videoDownloader = new VideoDownloader();
  (global as any).videoDownloader = videoDownloader;
  (global as any).viewsManager = viewsManager;

  // Real-time Ad & Tracker block notification to UI
  profileManager.setAdBlockListener((profileId, count) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('adblock-count-updated', { profileId, count });
    }
  });

  // Automatically import local Chrome bookmarks if available into profile
  try {
    globalBrowserImporter.autoImportLocalChromeIfPresent(store);
  } catch (err) {
    console.warn('autoImportLocalChrome notice:', err);
  }

  // Lazy initialization: do NOT eagerly boot all 11 social views simultaneously at startup.
  // Social accounts mount smoothly on first click in LeftRail, keeping the Intel MacBook Pro cool and silent.
  try {
    const socialAccounts = store.getSocialAccounts();
    viewsManager.initSocialAccounts(socialAccounts);
  } catch (err) {
    console.warn('initSocialAccounts notice:', err);
  }

  // Set up Touch Bar for 2019 MacBook Pro with Touch Bar
  try {
    const touchBar = createStudioTouchBar(mainWindow, {
      onHome: () => {
        viewsManager.showHomeDashboard();
        mainWindow?.webContents.send('active-tab-changed', null);
      },
      onBack: () => {
        const active = viewsManager.getActiveTab();
        if (active) viewsManager.goBack(active.id);
      },
      onForward: () => {
        const active = viewsManager.getActiveTab();
        if (active) viewsManager.goForward(active.id);
      },
      onReload: () => {
        const active = viewsManager.getActiveTab();
        if (active) viewsManager.reload(active.id);
      },
      onDownload: () => {
        const active = viewsManager.getActiveTab();
        if (active) {
          mainWindow?.webContents.send('trigger-download', { url: active.url });
        }
      },
      onToggleTheme: () => {
        mainWindow?.webContents.send('toggle-theme');
      },
      onLock: () => {
        viewsManager.setLocked(true);
        viewsManager.showHomeDashboard();
        mainWindow?.webContents.send('lock-app');
      },
    });
    mainWindow.setTouchBar(touchBar);
  } catch (err) {
    console.warn('TouchBar setup notice:', err);
  }

  // Load URL or dist/index.html
  const isDev = process.env.NODE_ENV === 'development' || (!app.isPackaged && !!process.env.VITE_DEV_SERVER_URL);
  const distPath = path.join(__dirname, '../dist/index.html');

  console.log(`[Main] Loading path: ${distPath} (packaged: ${app.isPackaged})`);

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(distPath).catch((err) => {
      console.error('[Main] Failed to load index.html from path:', distPath, err);
      mainWindow?.loadURL('http://localhost:5173').catch((fallbackErr) => {
        console.error('[Main] Dev server fallback also failed:', fallbackErr);
      });
    });
  }

  // Monitor renderer health and errors
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.error(`[Renderer Fail] Code ${errorCode}: ${errorDescription} (${validatedURL})`);
  });

  mainWindow.webContents.on('render-process-gone', (event, details) => {
    console.error('[Renderer Crash] Render process gone:', details);
  });

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    if (level >= 2) {
      console.error(`[Renderer Console Error] (${sourceId}:${line}) ${message}`);
    } else {
      console.log(`[Renderer Console] ${message}`);
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('blur', () => { /* keep scrcpy alive across normal app switches */ });
  const raiseScrcpy = () => {
    try {
      require('child_process').execFileSync('osascript', ['-e', 'tell application "System Events" to set frontmost of process "scrcpy" to true'], { timeout: 1500 });
    } catch { /* assistive access may be off */ }
    setTimeout(() => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.focus(); }, 120);
  };
  const handleMinimizeHide = () => {
    if ((scrcpyStageActive || scrcpyProcess) && Date.now() - scrcpyLaunchedAt >= 300) {
      scrcpyWasActiveBeforeMinimize = true;
      scrcpyStageActive = true;
      if (scrcpyProcess) { (scrcpyProcess as any).__akbIntentionalStop = true; try { scrcpyProcess.kill('SIGTERM'); } catch {} scrcpyProcess = null; scrcpyPid = null; }
      stopScrcpyWindowSync();
    }
  };
  const restoreMirror = () => {
    if (!scrcpyStageActive) return;
    if (scrcpyWasActiveBeforeMinimize && !scrcpyProcess) {
      scrcpyWasActiveBeforeMinimize = false;
      scrcpyStageActive = true;
      void startAndroidMirror({ viewportBounds: scrcpyLastBounds, borderless: scrcpyBorderless }).then(() => { setTimeout(raiseScrcpy, 400); });
    } else if (scrcpyProcess) {
      raiseScrcpy();
    }
  };
  mainWindow.on('focus', restoreMirror);
  mainWindow.on('minimize', handleMinimizeHide);
  mainWindow.on('hide', handleMinimizeHide);
  mainWindow.on('restore', restoreMirror);
  mainWindow.on('show', restoreMirror);
  mainWindow.on('closed', () => {
    stopAndroidMirror();
    mainWindow = null;
  });

  registerShortcuts();
}

function registerShortcuts() {
  // Cmd+L to lock app
  globalShortcut.register('CommandOrControl+L', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      viewsManager.setLocked(true);
      viewsManager.showHomeDashboard();
      mainWindow.webContents.send('lock-app');
    }
  });
}

// Power monitor auto-lock on sleep/lock-screen
powerMonitor.on('lock-screen', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    viewsManager.setLocked(true);
    viewsManager.showHomeDashboard();
    mainWindow.webContents.send('lock-app');
  }
});

powerMonitor.on('suspend', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    viewsManager.setLocked(true);
    viewsManager.showHomeDashboard();
    mainWindow.webContents.send('lock-app');
  }
});

const STUDIO_NATIVE_APPS: Record<string, string[]> = {
  appflowy: ['AppFlowy.app'],
  openwhispr: ['OpenWhispr.app'],
  voicestudio: ['VoiceStudio.app', 'Voice Studio.app', 'OmniVoice Studio.app'],
  cap: ['Cap.app'],
  handy: ['Handy.app'],
  localsend: ['LocalSend.app'],
  opencut: ['OpenCut.app'],
  affine: ['AFFiNE.app'],
  kdenlive: ['kdenlive.app', 'Kdenlive.app'],
  openshot: ['OpenShot Video Editor.app', 'OpenShot.app'],
};

const STUDIO_TOOL_RELEASES: Record<string, string> = {
  postiz: 'https://github.com/gitroomhq/postiz-app/releases',
  appflowy: 'https://github.com/AppFlowy-IO/AppFlowy/releases',
  nocodb: 'https://github.com/nocodb/nocodb/releases',
  openwhispr: 'https://github.com/OpenWhispr/openwhispr/releases',
  voicestudio: 'https://github.com/debpalash/VoiceStudio/releases',
  cap: 'https://github.com/CapSoftware/Cap/releases',
  handy: 'https://github.com/cjpais/Handy/releases',
  localsend: 'https://github.com/localsend/localsend/releases',
  'open-webui': 'https://github.com/open-webui/open-webui/releases',
  librechat: 'https://github.com/danny-avila/LibreChat/releases',
  'open-notebook': 'https://github.com/lfnovo/open-notebook/releases',
  vane: 'https://github.com/ItzCrazyKns/Vane/releases',
  seedvr2: 'https://github.com/numz/ComfyUI-SeedVR2_VideoUpscaler/releases',
  opencut: 'https://github.com/OpenCut-app/OpenCut/releases',
  affine: 'https://github.com/toeverything/AFFiNE/releases',
};

const isStudioLocalHost = (hostname: string): boolean =>
  hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '0.0.0.0';

const probeStudioLocalUrl = (targetUrl: string): Promise<boolean> =>
  new Promise((resolve) => {
    try {
      const parsed = new URL(targetUrl);
      if (!isStudioLocalHost(parsed.hostname)) {
        resolve(false);
        return;
      }
      const port = Number(parsed.port || (parsed.protocol === 'https:' ? 443 : 80));
      if (!port) {
        resolve(false);
        return;
      }
      const socket = nodeNet.connect({ host: parsed.hostname, port });
      const finish = (open: boolean) => {
        socket.removeAllListeners();
        socket.destroy();
        resolve(open);
      };
      socket.setTimeout(900);
      socket.once('connect', () => finish(true));
      socket.once('error', () => finish(false));
      socket.once('timeout', () => finish(false));
    } catch {
      resolve(false);
    }
  });

const openStudioTab = (targetUrl: string): boolean => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const profileId = store?.getSettings().activeProfileId || 'boatengkojoalfred';
  mainWindow.webContents.send('open-new-tab-requested', { url: targetUrl, profileId });
  return true;
};

const launchNativeStudioApp = async (appId: string): Promise<string | null> => {
  const candidates = STUDIO_NATIVE_APPS[appId] || [];
  const directories = ['/Applications', path.join(app.getPath('home'), 'Applications')];
  for (const candidate of candidates) {
    for (const directory of directories) {
      const appPath = path.join(directory, candidate);
      if (!fs.existsSync(appPath)) continue;
      const error = await shell.openPath(appPath);
      if (!error) return appPath;
      console.warn(`Could not open ${appPath}:`, error);
    }
  }
  return null;
};

// Setup IPC Handlers
function setupIpcHandlers() {
  // Profiles & Avatars
  ipcMain.handle('get-profiles', () => profileManager.getProfiles());
  ipcMain.handle('add-profile', (_, { name, email, color }) => profileManager.addProfile(name, email, color));
  ipcMain.handle('update-profile', (_, { id, updates }) => profileManager.updateProfile(id, updates));
  ipcMain.handle('delete-profile', (_, id) => profileManager.deleteProfile(id));

  // Async fast saving for custom avatars
  ipcMain.handle('save-avatar', async (_, { targetId, base64Data, mimeType }) =>
    await profileManager.saveAvatar(targetId, base64Data, mimeType)
  );

  // Fast, non-blocking native file picker for avatars
  ipcMain.handle('pick-avatar-dialog', async (_, targetId: string = 'hero-portrait') => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Select Studio Portrait Photo',
        buttonLabel: 'Select Portrait',
        properties: ['openFile'],
        filters: [
          { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'avif'] },
        ],
      });

      if (result.canceled || result.filePaths.length === 0) {
        return null;
      }

      const selectedPath = result.filePaths[0];
      return await profileManager.saveAvatarFromFile(targetId, selectedPath);
    } catch (err) {
      console.warn('pick-avatar-dialog error:', err);
      return null;
    }
  });

  ipcMain.handle('get-hero-portrait', () => profileManager.getHeroPortrait());

  // Settings
  ipcMain.handle('get-settings', () => store.getSettings());
  ipcMain.handle('save-settings', (_, settings: Partial<AppSettings>) => store.saveSettings(settings));

  // Social Multi-Accounts
  ipcMain.handle('get-social-accounts', () => store.getSocialAccounts());
  ipcMain.handle('add-social-account', (_, { platformId, name, customUrl }: { platformId: SocialPlatformId; name: string; customUrl?: string }) => {
    const created = store.addSocialAccount(platformId, name, customUrl);
    viewsManager.getOrCreateSocialView(created);
    return created;
  });
  ipcMain.handle('update-social-account', (_, { id, updates }: { id: string; updates: Partial<SocialAccount> }) =>
    store.updateSocialAccount(id, updates)
  );
  ipcMain.handle('delete-social-account', (_, id: string) => {
    viewsManager.deleteSocialView(id);
    return store.deleteSocialAccount(id);
  });
  ipcMain.handle('activate-social-account', (_, id: string) => viewsManager.activateSocialAccount(id));

  ipcMain.on('whatsapp-observer-event', (event, payload: any) => {
    if (!payload || typeof payload !== 'object') return;
    const account = resolveSocialAccountForWebContents(event.sender);
    const accountId = account?.id || payload.accountId || null;
    const accountName = account?.name || 'WhatsApp';
    if (payload.type === 'unread') {
      updateSocialUnread(accountId, Number(payload.count) || 0, payload.title);
      return;
    }
    if (payload.type === 'notification') {
      emitChatNotification({
        accountId,
        accountName,
        sender: String(payload.title || accountName),
        text: String(payload.body || ''),
        timestamp: Date.now(),
      });
    }
  });

  ipcMain.handle('set-drawer-open', (_, isOpen: boolean) => viewsManager.setDrawerOpen(isOpen));
  ipcMain.handle('set-shield-open', (_, isOpen: boolean) => viewsManager.setShieldPopoverOpen(isOpen));
  ipcMain.handle('set-bookmarks-visible', (_, visible: boolean) => viewsManager.setBookmarksBarVisible(visible));

  // Tabs & Views
  ipcMain.handle('create-tab', (_, { profileId, url }) => {
    const tab = viewsManager.createTab(profileId, url);
    viewsManager.activateTab(tab.id);
    return {
      id: tab.id,
      profileId: tab.profileId,
      url: tab.url,
      title: tab.title,
      favicon: tab.favicon,
      canGoBack: tab.canGoBack,
      canGoForward: tab.canGoForward,
      isLoading: tab.isLoading,
    };
  });

  ipcMain.handle('activate-tab', (_, tabId: string) => viewsManager.activateTab(tabId));
  ipcMain.handle('close-tab', (_, tabId: string) => viewsManager.closeTab(tabId));
  ipcMain.handle('navigate-tab', (_, { tabId, url }) => viewsManager.navigateTab(tabId, url));
  ipcMain.handle('go-back', (_, tabId: string) => viewsManager.goBack(tabId));
  ipcMain.handle('go-forward', (_, tabId: string) => viewsManager.goForward(tabId));
  ipcMain.handle('reload-tab', (_, tabId: string) => viewsManager.reload(tabId));
  ipcMain.handle('show-home-dashboard', () => viewsManager.showHomeDashboard());
  ipcMain.handle('detach-views', () => viewsManager.detachAllViews());
  ipcMain.handle('set-overlay-active', (_, active: boolean) => viewsManager.setOverlayActive(active));
  ipcMain.handle('set-split-screen', (_, { enabled, rightTabId }) =>
    viewsManager.setSplitScreen(enabled, rightTabId)
  );
  ipcMain.handle('update-view-bounds', (_, bounds: Partial<ViewBounds>) => viewsManager.setBounds(bounds));

  // Video Downloader
  ipcMain.handle('get-video-info', async (_, videoUrl: string) => {
    const activeProfileId = store.getSettings().activeProfileId || 'boatengkojoalfred';
    const sessions = [
      viewsManager.getSessionForUrlOrActive(videoUrl),
      profileManager.getSession(activeProfileId),
    ];
    return videoDownloader.getVideoInfo(videoUrl, sessions);
  });
  ipcMain.handle('start-download', async (_, { url, format, quality, customTitle }) => {
    const activeProfileId = store.getSettings().activeProfileId || 'boatengkojoalfred';
    const sessions = [
      viewsManager.getSessionForUrlOrActive(url),
      profileManager.getSession(activeProfileId),
    ];
    return videoDownloader.startDownload(
      url,
      format,
      quality,
      mainWindow,
      customTitle,
      sessions,
      () => viewsManager.getCapturedMedia(url)
    );
  });
  ipcMain.handle('show-in-folder', (_, filePath: string) => videoDownloader.showInFolder(filePath));
  ipcMain.handle('get-downloads-dir', () => videoDownloader.getDownloadsDir());

  // Touch ID & PIN Lock
  ipcMain.handle('can-prompt-touch-id', () => {
    if (process.platform !== 'darwin') return false;
    try {
      return systemPreferences.canPromptTouchID();
    } catch {
      return false;
    }
  });

  ipcMain.handle('prompt-touch-id', async (_, reason = 'Unlock AKB Studio OS') => {
    if (process.platform !== 'darwin') return true;
    try {
      if (systemPreferences.canPromptTouchID()) {
        await systemPreferences.promptTouchID(reason);
        return true;
      }
      return false;
    } catch (err) {
      console.warn('Touch ID prompt rejected or failed:', err);
      return false;
    }
  });

  ipcMain.handle('verify-pin', (_, pin: string) => {
    const settings = store.getSettings();
    const correctPin = settings.pinCode || '1234';
    return pin === correctPin;
  });

  ipcMain.handle('set-pin', (_, newPin: string) => {
    return store.saveSettings({ pinCode: newPin });
  });

  ipcMain.handle('set-locked', async (_, locked: boolean) => {
    viewsManager.setLocked(locked);
    await setScrcpyLocked(locked);
  });
  ipcMain.handle('is-locked', () => viewsManager.getIsLocked());

  // Microphone permissions
  ipcMain.handle('check-mic-permission', async () => {
    if (process.platform !== 'darwin') return true;
    try {
      return systemPreferences.getMediaAccessStatus('microphone') === 'granted';
    } catch {
      return true;
    }
  });

  ipcMain.handle('ask-mic-permission', async () => {
    if (process.platform !== 'darwin') return true;
    try {
      return await systemPreferences.askForMediaAccess('microphone');
    } catch {
      return false;
    }
  });

  ipcMain.handle('launch-native-app', async (_event, appName: string) => {
    const raw = String(appName || '').trim();
    const id = raw.toLowerCase().replace(/\.app$/i, '').trim();
    const map: Record<string, string> = {
      kdenlive: '/Applications/kdenlive.app',
      'openshot video editor': '/Applications/OpenShot Video Editor.app',
      openshot: '/Applications/OpenShot Video Editor.app',
      photocraft: '/Applications/PhotoCraft.app',
      vectorcraft: '/Applications/VectorCraft.app',
      filmcraft: '/Applications/FilmCraft.app',
      lightcraft: '/Applications/LightCraft.app',
      pdfcraft: '/Applications/PdfCraft.app',
      effectcraft: '/Applications/EffectCraft.app',
      anicraft: '/Applications/AniCraft.app',
      designcraft: '/Applications/DesignCraft.app',
      figcraft: '/Applications/FigCraft.app',
      texturecraft: '/Applications/TextureCraft.app',
      materialcraft: '/Applications/MaterialCraft.app',
      soundcraft: '/Applications/SoundCraft.app',
      wordcraft: '/Applications/WordCraft.app',
      deckcraft: '/Applications/DeckCraft.app',
      cadcraft: '/Applications/CADCraft.app',
      gridcraft: '/Applications/GridCraft.app',
      'craft anything': '/Applications/Craft Anything.app',
      'artcraft launcher': '/Applications/ArtCraft Launcher.app',
      artcraft: '/Applications/ArtCraft Launcher.app',
    };
    const target = map[id] || (raw.startsWith('/Applications/') && raw.endsWith('.app') ? raw : '');
    if (!target) return { success: false, message: `Unknown native app: ${appName}` };
    try {
      if (!fs.existsSync(target)) return { success: false, message: `App not found at ${target}` };
      const err = await shell.openPath(target);
      if (err) return { success: false, message: err };
      const appLabel = path.basename(target, '.app');
      const dock = () => {
        const wb = mainWindow && !mainWindow.isDestroyed() ? mainWindow.getBounds() : null;
        if (!wb) return;
        const x = Math.round(wb.x + 230), y = Math.round(wb.y + 84), w = Math.max(400, Math.round(wb.width - 246)), h = Math.max(300, Math.round(wb.height - 100));
        const script = `tell application "System Events"
  try
    tell process "${appLabel}"
      set frontmost to true
      if (count of windows) > 0 then
        set position of window 1 to {${x}, ${y}}
        set size of window 1 to {${w}, ${h}}
      end if
    end tell
  end try
end tell`;
        void execFileAsync('osascript', ['-e', script], { timeout: 2500, ...execEnv }).catch(() => {});
      };
      setTimeout(dock, 600);
      setTimeout(dock, 1400);
      return { success: true, path: target };
    } catch (error: any) {
      return { success: false, message: error?.message || 'Failed to launch native app.' };
    }
  });

  ipcMain.handle(
    'launch-studio-tool',
    async (
      _,
      options: { id: string; url?: string; title?: string }
    ): Promise<{
      success: boolean;
      action?: 'app' | 'tab' | 'external' | 'error';
      kind?: 'native' | 'web' | 'install';
      url?: string;
      path?: string;
      message?: string;
    }> => {
      try {
        const id = (options?.id || '').toLowerCase().replace(/-hosted$/, '');
        const targetUrl = (options?.url || '').trim();
        const nativePath = await launchNativeStudioApp(id);
        if (nativePath) {
          return { success: true, action: 'app', kind: 'native', path: nativePath };
        }

        let targetIsLocal = false;
        if (targetUrl) {
          try {
            targetIsLocal = isStudioLocalHost(new URL(targetUrl).hostname);
          } catch {
            targetIsLocal = false;
          }
        }

        if (targetIsLocal) {
          if (await probeStudioLocalUrl(targetUrl)) {
            return openStudioTab(targetUrl)
              ? { success: true, action: 'tab', kind: 'web', url: targetUrl }
              : { success: false, action: 'error', kind: 'web', message: 'Studio window is unavailable.' };
          }
          const releaseUrl = STUDIO_TOOL_RELEASES[id];
          if (releaseUrl) {
            await shell.openExternal(releaseUrl);
            return { success: true, action: 'external', kind: 'install', url: releaseUrl };
          }
          return {
            success: false,
            action: 'error',
            kind: 'web',
            message: `${options?.title || 'This tool'} is not running on ${targetUrl}.`,
          };
        }

        const releaseUrl = STUDIO_TOOL_RELEASES[id];
        if (releaseUrl && (targetUrl === releaseUrl || !targetUrl)) {
          await shell.openExternal(releaseUrl);
          return { success: true, action: 'external', kind: 'install', url: releaseUrl };
        }

        if (targetUrl && openStudioTab(targetUrl)) {
          return { success: true, action: 'tab', kind: 'web', url: targetUrl };
        }

        return {
          success: false,
          action: 'error',
          message: `${options?.title || 'This tool'} could not be launched.`,
        };
      } catch (err: any) {
        console.warn('launch-studio-tool error:', err);
        return { success: false, action: 'error', message: err?.message || 'Could not launch this tool.' };
      }
    }
  );

  // System Chrome Launcher for Google / Gmail login
  ipcMain.handle('open-system-chrome', async (_, targetUrl?: string) => {
    const urlToOpen = targetUrl || 'https://accounts.google.com/ServiceLogin?continue=https://mail.google.com';
    try {
      if (process.platform === 'darwin') {
        const chromeApp = '/Applications/Google Chrome.app';
        if (fs.existsSync(chromeApp)) {
          spawn('open', ['-a', 'Google Chrome', urlToOpen]);
          return true;
        }
      } else if (process.platform === 'win32') {
        const localApp = process.env.LOCALAPPDATA || '';
        const progFiles = process.env.PROGRAMFILES || '';
        const progFilesX86 = process.env['ProgramFiles(x86)'] || '';
        const chromeCandidates = [
          path.join(progFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(progFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        ];
        for (const cand of chromeCandidates) {
          if (fs.existsSync(cand)) {
            spawn(cand, [urlToOpen], { detached: true });
            return true;
          }
        }
      }
      await shell.openExternal(urlToOpen);
      return true;
    } catch (err) {
      console.warn('open-system-chrome notice:', err);
      try {
        await shell.openExternal(urlToOpen);
        return true;
      } catch {
        return false;
      }
    }
  });

  // Chrome Google-Session Sync: Decrypt & Import Keychain/DPAPI Cookies directly into active session
  ipcMain.handle('detect-chrome-profiles', () => globalChromeSessionSync.detectChromeProfiles());

  ipcMain.handle(
    'sync-chrome-session',
    async (
      _,
      {
        profileId,
        chromeProfileFolder,
        targetUrl = 'https://mail.google.com',
      }: {
        profileId: string;
        chromeProfileFolder?: string;
        targetUrl?: string;
      }
    ) => {
      try {
        const targetProf = profileManager.getProfiles().find((p) => p.id === profileId) || {
          id: profileId,
          name: profileId,
        };
        const sess = profileManager.getSession(profileId);
        const result = await globalChromeSessionSync.syncCookiesToSession(sess, chromeProfileFolder, targetProf);

        if (result.success) {
          profileManager.updateProfile(profileId, { isSignedIn: true });

          // If the active tab belongs to this profile and is on Google sign-in / rejected page, reload to destination
          const activeTab = viewsManager.getActiveTab();
          if (activeTab && (activeTab.profileId === profileId || viewsManager.isCurrentGoogleAuthPage())) {
            viewsManager.navigateTab(activeTab.id, targetUrl);
          }
        }

        return result;
      } catch (err) {
        console.error('sync-chrome-session IPC error:', err);
        return {
          success: false,
          count: 0,
          message: (err as any)?.message || String(err),
        };
      }
    }
  );

  // Ad & Tracker Blocker
  ipcMain.handle('get-blocked-ads-count', (_, profileId: string) => globalAdBlocker.getBlockedCount(profileId));
  ipcMain.handle('is-adblocker-enabled', (_, profileId: string) => globalAdBlocker.isEnabled(profileId));
  ipcMain.handle('set-adblocker-enabled', (_, { profileId, enabled }: { profileId: string; enabled: boolean }) => {
    globalAdBlocker.setEnabled(profileId, enabled);
    return true;
  });

  // Bookmarks
  ipcMain.handle('get-bookmarks', (_, profileId: string) => store.getBookmarks(profileId));
  ipcMain.handle(
    'add-bookmark',
    (_, { profileId, bookmark }: { profileId: string; bookmark: { title: string; url: string; favicon?: string } }) =>
      store.addBookmark(profileId, bookmark)
  );
  ipcMain.handle(
    'remove-bookmark',
    (_, { profileId, idOrUrl }: { profileId: string; idOrUrl: string }) =>
      store.removeBookmark(profileId, idOrUrl)
  );
  ipcMain.handle(
    'update-bookmark',
    (_, { profileId, id, updates }: { profileId: string; id: string; updates: Partial<Bookmark> }) =>
      store.updateBookmark(profileId, id, updates)
  );

  // Browser Importer & Vault
  ipcMain.handle('detect-browser-profiles', () => globalBrowserImporter.detectBrowserProfiles());
  ipcMain.handle(
    'import-browser-bookmarks',
    (_, { bookmarksPath, profileId }: { bookmarksPath: string; profileId: string }) =>
      globalBrowserImporter.importBookmarksToProfile(bookmarksPath, profileId, store)
  );
  ipcMain.handle('import-bookmarks-dialog', async (_, profileId: string) => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Select Bookmarks File',
        buttonLabel: 'Import Bookmarks',
        properties: ['openFile'],
        filters: [{ name: 'Bookmarks', extensions: ['html', 'json', 'htm'] }],
      });
      if (result.canceled || result.filePaths.length === 0) return [];
      const selectedPath = result.filePaths[0];
      const content = fs.readFileSync(selectedPath, 'utf-8');
      const isHtml =
        selectedPath.endsWith('.html') ||
        selectedPath.endsWith('.htm') ||
        content.includes('<A HREF=') ||
        content.includes('<a href=');
      return globalBrowserImporter.importBookmarksToProfile(
        isHtml ? content : selectedPath,
        profileId,
        store,
        isHtml
      );
    } catch (e) {
      console.warn('import-bookmarks-dialog error:', e);
      return [];
    }
  });

  ipcMain.handle('import-passwords-dialog', async () => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Select Exported Passwords CSV',
        buttonLabel: 'Import Passwords',
        properties: ['openFile'],
        filters: [{ name: 'CSV Files', extensions: ['csv'] }],
      });
      if (result.canceled || result.filePaths.length === 0) return [];
      const selectedPath = result.filePaths[0];
      const content = fs.readFileSync(selectedPath, 'utf-8');
      const parsed = globalBrowserImporter.parsePasswordsCsv(content);
      const existing = globalBrowserImporter.getVaultCredentials();
      const merged = [...existing, ...parsed];
      globalBrowserImporter.saveVaultCredentials(merged);
      return merged;
    } catch (e) {
      console.warn('import-passwords-dialog error:', e);
      return [];
    }
  });

  ipcMain.handle('get-vault-credentials', () => globalBrowserImporter.getVaultCredentials());
  ipcMain.handle('delete-vault-credential', (_, id: string) =>
    globalBrowserImporter.deleteVaultCredential(id)
  );

  ipcMain.handle('check-scrcpy', async () => {
    const scrcpy = await findExecutable('scrcpy', ['/opt/homebrew/bin/scrcpy', '/usr/local/bin/scrcpy', '/usr/bin/scrcpy']);
    return scrcpy ? { installed: true, path: scrcpy } : { installed: false };
  });

  ipcMain.handle('launch-scrcpy', async (_event, options?: { audioMode?: ScrcpyAudioMode; docked?: boolean; viewportBounds?: ScrcpyWindowBounds | null; borderless?: boolean }) => {
    if (options?.audioMode) scrcpyAudioMode = options.audioMode;
    if (typeof options?.borderless === 'boolean') scrcpyBorderless = options.borderless;
    scrcpyVoiceFallback = false;
    const initialPolicy: ScrcpyAudioPolicy = scrcpyAudioMode === 'mute' ? 'no-audio' : 'normal';
    const result = await startScrcpyProcess({ audioPolicy: initialPolicy, retryCount: 0, viewportBounds: options?.viewportBounds || null, borderless: scrcpyBorderless });
    sendScrcpyStatus(result.message);
    return { ok: true, started: true, docked: scrcpyBorderless, borderless: scrcpyBorderless, ...result, mode: scrcpyAudioMode, fallback: scrcpyVoiceFallback };
  });

  ipcMain.handle('stop-scrcpy', async () => {
    scrcpyLaunchedAt = 0;
    scrcpyStageActive = false;
    scrcpyWasActiveBeforeMinimize = false;
    stopAndroidMirror();
    sendScrcpyStatus('Android mirror disconnected.');
    return { success: true };
  });

  ipcMain.handle('set-scrcpy-visible', async (_event, visible: boolean) => {
    await setScrcpyVisible(Boolean(visible));
    return { success: true };
  });

  ipcMain.handle('scrcpy-snap-viewport', async (_event, options?: { borderless?: boolean }) => {
    if (typeof options?.borderless === 'boolean') scrcpyBorderless = options.borderless;
    else scrcpyBorderless = true;
    await snapScrcpyToLiveViewport();
    return { success: true, accessibilityTrusted: true, hint: '', borderless: scrcpyBorderless };
  });

  ipcMain.on('report-scrcpy-viewport', (_event, bounds: ScrcpyWindowBounds | null) => {
    if (bounds && bounds.width > 0 && bounds.height > 0) scrcpyLastBounds = bounds;
  });
  ipcMain.handle('android-mirror-set-active', async (_event, active: boolean) => {
    scrcpyStageActive = Boolean(active);
    await setScrcpyVisible(scrcpyStageActive);
    return { success: true };
  });

  ipcMain.handle('android-mirror-info', async () => {
    await refreshAndroidDeviceResolution();
    return { width: androidDeviceResolution.width, height: androidDeviceResolution.height };
  });
  ipcMain.handle('android-mirror-tap', async (_event, payload: { x: number; y: number }) => {
    return runAndroidInput(`input tap ${Math.max(0, Math.round(payload.x))} ${Math.max(0, Math.round(payload.y))}`);
  });
  ipcMain.handle('android-mirror-swipe', async (_event, payload: { x1: number; y1: number; x2: number; y2: number; duration: number }) => {
    return runAndroidInput(`input touchscreen swipe ${Math.round(payload.x1)} ${Math.round(payload.y1)} ${Math.round(payload.x2)} ${Math.round(payload.y2)} ${Math.max(50, Math.round(payload.duration || 120))}`);
  });
  ipcMain.handle('android-mirror-text', async (_event, text: string) => {
    const raw = String(text || '');
    if (!raw) return { success: true, message: '' };
    const safe = raw.replace(/\\/g, '\\\\').replace(/ /g, '%s').replace(/["'`$&|;<>()[\]{}]/g, (m) => `\\${m}`);
    return runAndroidInput(`input text ${safe}`);
  });

  ipcMain.handle('probe-studio-url', async (_event, targetUrl: string) => {
    return { active: await probeStudioLocalUrl(String(targetUrl || '')) };
  });

  
  ipcMain.handle('github-release-search', async (_event, query: string) => {
    const q = (query || '').trim();
    if (!q) return { success: false, message: 'Enter a GitHub repo (owner/repo) or search keyword.', items: [] };
    try {
      const headers: Record<string, string> = {
        'User-Agent': 'AKB-Studio-OS',
        'Accept': 'application/vnd.github+json',
      };
      const repoMatch = q.match(/^(?:https?:\/\/github\.com\/)?([\w.-]+\/[\w.-]+?)(?:\.git|\/.*)?$/i);
      if (repoMatch) {
        const repoSlug = repoMatch[1];
        const relRes = await fetch(`https://api.github.com/repos/${repoSlug}/releases/latest`, { headers });
        if (!relRes.ok) return { success: false, message: `No release found for ${repoSlug} (HTTP ${relRes.status})`, items: [] };
        const rel: any = await relRes.json();
        return {
          success: true,
          items: [{
            repo: repoSlug,
            tag: rel.tag_name || 'latest',
            name: rel.name || repoSlug,
            publishedAt: rel.published_at || '',
            htmlUrl: rel.html_url || `https://github.com/${repoSlug}/releases`,
            assets: (rel.assets || []).map((a: any) => ({
              name: a.name,
              size: a.size,
              downloadUrl: a.browser_download_url,
            })),
          }],
        };
      }
      const searchRes = await fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=6`, { headers });
      if (!searchRes.ok) return { success: false, message: `GitHub search failed (HTTP ${searchRes.status})`, items: [] };
      const searchJson: any = await searchRes.json();
      const repos = (searchJson.items || []).slice(0, 5);
      const items: any[] = [];
      for (const r of repos) {
        try {
          const rr = await fetch(`https://api.github.com/repos/${r.full_name}/releases/latest`, { headers });
          if (!rr.ok) continue;
          const rel: any = await rr.json();
          items.push({
            repo: r.full_name,
            tag: rel.tag_name || 'latest',
            name: rel.name || r.name,
            publishedAt: rel.published_at || '',
            htmlUrl: rel.html_url || r.html_url,
            assets: (rel.assets || []).map((a: any) => ({
              name: a.name,
              size: a.size,
              downloadUrl: a.browser_download_url,
            })),
          });
        } catch {}
      }
      return { success: true, items, message: items.length ? '' : 'No GitHub releases found for that query.' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'GitHub API error.', items: [] };
    }
  });

  ipcMain.handle('github-release-install-apk', async (_event, payload: { downloadUrl: string; filename: string }) => {
    try {
      const adb = await findExecutable('adb', ['/usr/local/bin/adb', '/opt/homebrew/bin/adb', '/usr/bin/adb']);
      if (!adb) return { success: false, message: 'adb not found on system.' };
      const serial = await ensureAdbDevice();
      if (!serial) return { success: false, message: 'No Android device connected via ADB.' };
      const safeName = (payload.filename || 'app.apk').replace(/[^a-zA-Z0-9._-]/g, '_');
      const tmpApk = path.join(os.tmpdir(), safeName);
      const res = await fetch(payload.downloadUrl, { headers: { 'User-Agent': 'AKB-Studio-OS' } });
      if (!res.ok) return { success: false, message: `Download failed (HTTP ${res.status})` };
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(tmpApk, buf);
      const out = await runAdbCommand(['-s', serial, 'install', '-r', tmpApk]);
      try { fs.unlinkSync(tmpApk); } catch {}
      return { success: out.success, message: out.message || `Installed ${safeName} to ${serial}` };
    } catch (err: any) {
      return { success: false, message: err?.message || 'APK install failed.' };
    }
  });

  ipcMain.handle('scrcpy-control', async (_event, action: string) => {
    const keyEvents: Record<string, number> = { answer: 5, end: 6, back: 4, home: 3, recents: 187 };
    if (action === 'screenshot') {
      const result = await captureAndroidScreenshot();
      sendScrcpyStatus(result.message);
      return result;
    }
    if (action === 'wake') {
      await runAndroidInput('input keyevent 224');
      const swipe = await runAndroidInput('input swipe 540 1900 540 600 250');
      sendScrcpyStatus(swipe.success ? 'Woke and unlocked Android.' : `Wake/unlock: ${swipe.message}`);
      return { success: swipe.success, message: swipe.success ? 'Woke and unlocked Android.' : swipe.message };
    }
    if (action === 'screen-off') {
      const r = await runAndroidInput('input keyevent 223');
      sendScrcpyStatus(r.success ? 'Screen off keyevent sent.' : r.message);
      return { success: r.success, message: r.message };
    }
    const keyEvent = keyEvents[action];
    if (!keyEvent) return { success: false, message: `Unknown scrcpy control: ${action}` };
    const result = await runAndroidInput(`input keyevent ${keyEvent}`);
    sendScrcpyStatus(result.success ? `${action} sent to Android.` : result.message);
    return result;
  });

  ipcMain.handle('install-scrcpy', async () => {
    const brew = await findExecutable('brew', ['/opt/homebrew/bin/brew', '/usr/local/bin/brew']);
    return new Promise<{ success: boolean; message: string }>((resolve) => {
      const child = spawn(brew || 'brew', ['install', 'scrcpy'], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let output = '';
      child.stdout?.on('data', (d: Buffer) => { output += d.toString(); });
      child.stderr?.on('data', (d: Buffer) => { output += d.toString(); });
      child.on('close', (code: number | null) => {
        resolve({ success: code === 0, message: output.slice(-500) });
      });
      child.on('error', (err: Error) => {
        resolve({ success: false, message: err.message });
      });
    });
  });

  // ── Studio Capture: Screen Capture & Sources ────────────────────────────
  ipcMain.handle('get-capture-sources', async () => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 320, height: 200 },
      });
      return sources.map((s) => ({
        id: s.id,
        name: s.name,
        thumbnail: s.thumbnail.toDataURL(),
        appIcon: s.appIcon ? s.appIcon.toDataURL() : null,
      }));
    } catch (err: any) {
      console.warn('get-capture-sources error:', err);
      return [];
    }
  });

  ipcMain.handle('save-screenshot', async (_, { dataUrl, filename }: { dataUrl: string; filename?: string }) => {
    try {
      const capturesDir = path.join(app.getPath('downloads'), 'AKB Studio Captures');
      if (!fs.existsSync(capturesDir)) {
        fs.mkdirSync(capturesDir, { recursive: true });
      }
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const fname = filename || `screenshot-${ts}.png`;
      const outPath = path.join(capturesDir, fname);

      // Strip data URL prefix
      const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
      const buf = Buffer.from(base64, 'base64');
      fs.writeFileSync(outPath, buf);

      // Copy to clipboard
      const img = nativeImage.createFromBuffer(buf);
      clipboard.writeImage(img);

      return { success: true, path: outPath };
    } catch (err: any) {
      console.warn('save-screenshot error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('save-recording', async (_, { buffer, filename }: { buffer: ArrayBuffer; filename?: string }) => {
    try {
      const capturesDir = path.join(app.getPath('downloads'), 'AKB Studio Captures');
      if (!fs.existsSync(capturesDir)) {
        fs.mkdirSync(capturesDir, { recursive: true });
      }
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const fname = filename || `recording-${ts}.webm`;
      const outPath = path.join(capturesDir, fname);
      fs.writeFileSync(outPath, Buffer.from(buffer));
      return { success: true, path: outPath };
    } catch (err: any) {
      console.warn('save-recording error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('open-captures-folder', async () => {
    const capturesDir = path.join(app.getPath('downloads'), 'AKB Studio Captures');
    if (!fs.existsSync(capturesDir)) {
      fs.mkdirSync(capturesDir, { recursive: true });
    }
    shell.openPath(capturesDir);
  });

  // ── Media Toolkit: FFmpeg Trim, Compress, Extract Audio ─────────────────
  const getFFmpegPath = (): string => {
    if (app.isPackaged) {
      return path.join(process.resourcesPath, 'bin', 'ffmpeg');
    }
    return path.join(__dirname, '../bin/ffmpeg');
  };

  const getMediaToolkitOutDir = (): string => {
    const dir = path.join(app.getPath('downloads'), 'AKB Studio Downloads');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return dir;
  };

  ipcMain.handle('media-toolkit-pick-file', async () => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Select Media File',
        buttonLabel: 'Select',
        properties: ['openFile'],
        filters: [
          { name: 'Media Files', extensions: ['mp4', 'mov', 'mkv', 'wav', 'mp3', 'aac', 'm4a', 'webm'] },
        ],
      });
      if (result.canceled || result.filePaths.length === 0) return null;
      const fpath = result.filePaths[0];
      // Get basic file info
      return { path: fpath, name: path.basename(fpath) };
    } catch (err: any) {
      console.warn('media-toolkit-pick-file error:', err);
      return null;
    }
  });

  ipcMain.handle(
    'media-toolkit-thumbnail',
    async (_event, inputPath: string) => {
      try {
        if (!inputPath || !fs.existsSync(inputPath)) {
          return { success: false, error: 'Source file no longer exists.' };
        }
        const ffmpegBin = getFFmpegPath();
        const extractFrame = (seek: string): Promise<{ chunks: Buffer[]; stderr: string }> =>
          new Promise((resolve) => {
            const child = spawn(
              ffmpegBin,
              [
                '-y',
                '-ss',
                seek,
                '-i',
                inputPath,
                '-vframes',
                '1',
                '-q:v',
                '4',
                '-f',
                'image2pipe',
                '-vcodec',
                'mjpeg',
                'pipe:1',
              ],
              { stdio: ['ignore', 'pipe', 'pipe'] }
            );
            const chunks: Buffer[] = [];
            let stderr = '';
            child.stdout?.on('data', (chunk: Buffer) => chunks.push(chunk));
            child.stderr?.on('data', (chunk: Buffer) => {
              stderr += chunk.toString();
            });
            child.on('close', (code: number | null) => resolve({ chunks: code === 0 ? chunks : [], stderr }));
            child.on('error', (err: Error) => resolve({ chunks: [], stderr: stderr || err.message }));
          });

        let extracted = await extractFrame('00:00:01');
        if (extracted.chunks.length === 0) extracted = await extractFrame('00:00:00');
        const buffer = Buffer.concat(extracted.chunks);
        if (!buffer.length) {
          return { success: false, error: 'No video frame could be extracted from this file.' };
        }

        const durationMatch = extracted.stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
        const resolutionMatch = extracted.stderr.match(/Video:[^\n]*?\b(\d{2,5})x(\d{2,5})\b/);
        const duration = durationMatch
          ? `${durationMatch[1]}:${durationMatch[2]}:${String(Math.floor(Number(durationMatch[3]))).padStart(2, '0')}`
          : undefined;
        const durationSeconds = durationMatch
          ? Number(durationMatch[1]) * 3600 + Number(durationMatch[2]) * 60 + Number(durationMatch[3])
          : undefined;

        return {
          success: true,
          thumbnail: `data:image/jpeg;base64,${buffer.toString('base64')}`,
          duration,
          durationSeconds,
          hasAudio: /Audio:/.test(extracted.stderr),
          width: resolutionMatch ? parseInt(resolutionMatch[1], 10) : undefined,
          height: resolutionMatch ? parseInt(resolutionMatch[2], 10) : undefined,
        };
      } catch (err: any) {
        console.warn('media-toolkit-thumbnail error:', err);
        return { success: false, error: err?.message || 'Could not read video preview.' };
      }
    }
  );

  ipcMain.handle(
    'media-toolkit-process',
    async (
      _,
      {
        inputPath,
        operation,
        trimStart,
        trimEnd,
        quality,
        outputName,
        segments,
        duration,
        hasAudio,
        cropMode,
        titleText,
        speed,
        rotation,
        flip,
        volume,
        fadeIn,
        fadeOut,
        stillFormat,
        stillTime,
        fps,
      }: {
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
      }
    ) => {
      try {
        const ffmpegBin = getFFmpegPath();
        const outDir = getMediaToolkitOutDir();
        const ext = path.extname(inputPath).toLowerCase();
        const baseName = path.basename(inputPath, ext);
        const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

        const parseSeconds = (value?: string): number | undefined => {
          if (!value) return undefined;
          if (/^\d+(?:\.\d+)?$/.test(value)) return Number(value);
          const parts = value.split(':').map(Number);
          if (parts.some((part) => Number.isNaN(part))) return undefined;
          if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
          if (parts.length === 2) return parts[0] * 60 + parts[1];
          return parts[0];
        };
        const ffTime = (seconds: number): string => {
          const hours = Math.floor(seconds / 3600);
          const minutes = Math.floor((seconds % 3600) / 60);
          const secs = Math.floor(seconds % 60);
          const millis = Math.floor((seconds % 1) * 1000);
          return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
        };
        const startSeconds = parseSeconds(trimStart) ?? 0;
        const endSeconds = parseSeconds(trimEnd);
        const videoQuality = quality === '480p' ? '480p' : quality === '720p' ? '720p' : '1080p';
        const targetHeight = videoQuality === '480p' ? 480 : videoQuality === '720p' ? 720 : 1080;
        const crf = videoQuality === '480p' ? '30' : videoQuality === '720p' ? '28' : '23';
        const encodeVideo = ['-c:v', 'libx264', '-preset', 'fast', '-crf', crf];
        const encodeAudio = ['-c:a', 'aac', '-b:a', '128k'];

        let outFile: string;
        let ffArgs: string[];

        if (operation === 'extract-audio') {
          outFile = path.join(outDir, outputName || `${baseName}-audio-${ts}.mp3`);
          ffArgs = ['-i', inputPath, '-vn', '-acodec', 'libmp3lame', '-q:a', '2', '-y', outFile];
        } else if (operation === 'multi-cut-join') {
          const cuts = (segments || [])
            .map((segment) => ({
              start: Math.max(0, segment.start),
              end: Math.max(0, segment.end),
            }))
            .filter((segment) => segment.end > segment.start + 0.05);
          if (cuts.length === 0) {
            cuts.push({ start: startSeconds, end: endSeconds ?? Number.MAX_SAFE_INTEGER });
          }
          outFile = path.join(outDir, outputName || `${baseName}-joined-${ts}.mp4`);
          const filters: string[] = [];
          cuts.forEach((segment, index) => {
            filters.push(`[0:v]trim=start=${segment.start}:end=${segment.end},setpts=PTS-STARTPTS[v${index}]`);
            if (hasAudio !== false) {
              filters.push(`[0:a]atrim=start=${segment.start}:end=${segment.end},asetpts=PTS-STARTPTS[a${index}]`);
            }
          });
          const concatInputs = cuts.map((_, index) => `[v${index}]${hasAudio === false ? '' : `[a${index}]`}`).join('');
          filters.push(`${concatInputs}concat=n=${cuts.length}:v=1:a=${hasAudio === false ? 0 : 1}[outv]${hasAudio === false ? '' : '[outa]'}`);
          ffArgs = [
            '-i', inputPath,
            '-filter_complex', filters.join(';'),
            '-map', '[outv]',
            ...(hasAudio === false ? [] : ['-map', '[outa]']),
            ...encodeVideo,
            ...encodeAudio,
            '-movflags', '+faststart',
            '-y', outFile,
          ];
        } else if (operation === 'shrink' || operation === 'compress') {
          outFile = path.join(outDir, outputName || `${baseName}-${videoQuality}-${ts}.mp4`);
          ffArgs = [
            '-i', inputPath,
            '-vf', `scale=-2:${targetHeight}`,
            ...encodeVideo,
            ...encodeAudio,
            '-movflags', '+faststart',
            '-y', outFile,
          ];
        } else if (operation === 'crop-social' || operation === 'crop') {
          const vHeight = videoQuality === '480p' ? 854 : videoQuality === '720p' ? 1280 : 1920;
          const vWidth = videoQuality === '480p' ? 480 : videoQuality === '720p' ? 720 : 1080;
          const barHeight = cropMode === 'titlebar' ? Math.round(vHeight * 0.12) : 0;
          const cropY = cropMode === 'top' ? '0' : cropMode === 'bottom' ? `ih-oh` : '(ih-oh)/2';
          const vfFilters = [
            `scale=-2:${vHeight - barHeight}:force_original_aspect_ratio=increase`,
            `crop=${vWidth}:${vHeight - barHeight}:${cropY}`,
          ];
          if (barHeight > 0) {
            vfFilters.push(`pad=${vWidth}:${vHeight}:0:${barHeight}:black`);
            vfFilters.push(`drawbox=x=0:y=0:w=iw:h=${barHeight}:color=black@0.78:t=fill`);
            if (titleText && titleText.trim()) {
              const safeTitle = titleText.replace(/'/g, '').slice(0, 80);
              vfFilters.push(`drawtext=text='${safeTitle}':fontcolor=white:fontsize=${Math.round(vWidth * 0.055)}:x=(w-text_w)/2:y=${Math.round(barHeight * 0.28)}`);
            }
          }
          outFile = path.join(outDir, outputName || `${baseName}-social-${ts}.mp4`);
          ffArgs = [
            '-i', inputPath,
            '-vf', vfFilters.join(','),
            ...encodeVideo,
            ...encodeAudio,
            '-movflags', '+faststart',
            '-y', outFile,
          ];
        } else if (operation === 'speed') {
          const rate = Math.min(2, Math.max(0.5, speed || 1));
          outFile = path.join(outDir, outputName || `${baseName}-speed-${rate}x-${ts}.mp4`);
          const vfFilters = [`setpts=PTS/${rate}`];
          if (rotation === 90) vfFilters.push('transpose=1');
          if (rotation === 180) vfFilters.push('hflip,vflip');
          if (rotation === 270) vfFilters.push('transpose=2');
          if (flip === 'horizontal') vfFilters.push('hflip');
          if (flip === 'vertical') vfFilters.push('vflip');
          ffArgs = [
            '-i', inputPath,
            '-vf', vfFilters.join(','),
            '-af', `atempo=${rate}`,
            ...encodeVideo,
            ...encodeAudio,
            '-movflags', '+faststart',
            '-y', outFile,
          ];
        } else if (operation === 'rotate-flip') {
          const vfFilters: string[] = [];
          if (rotation === 90) vfFilters.push('transpose=1');
          if (rotation === 180) vfFilters.push('hflip,vflip');
          if (rotation === 270) vfFilters.push('transpose=2');
          if (flip === 'horizontal') vfFilters.push('hflip');
          if (flip === 'vertical') vfFilters.push('vflip');
          if (vfFilters.length === 0) vfFilters.push('null');
          outFile = path.join(outDir, outputName || `${baseName}-orientation-${ts}.mp4`);
          ffArgs = [
            '-i', inputPath,
            '-vf', vfFilters.join(','),
            ...encodeVideo,
            ...encodeAudio,
            '-movflags', '+faststart',
            '-y', outFile,
          ];
        } else if (operation === 'audio-mixer') {
          outFile = path.join(outDir, outputName || `${baseName}-mixed-${ts}.mp4`);
          const filters = [`volume=${Math.min(4, Math.max(0, volume ?? 1))}`];
          if ((fadeIn || 0) > 0) filters.push(`fade=t=in:st=0:d=${fadeIn}`);
          if ((fadeOut || 0) > 0) {
            const outStart = Math.max(0, (duration || 0) - (fadeOut || 0));
            filters.push(`fade=t=out:st=${outStart}:d=${fadeOut}`);
          }
          ffArgs = [
            '-i', inputPath,
            '-af', filters.join(','),
            '-c:v', 'copy',
            '-c:a', 'aac',
            '-b:a', '192k',
            '-movflags', '+faststart',
            '-y', outFile,
          ];
        } else if (operation === 'still') {
          const format = stillFormat === 'gif' ? 'gif' : 'png';
          outFile = path.join(outDir, outputName || `${baseName}-still-${ts}.${format}`);
          if (format === 'gif') {
            const clipDuration = Math.max(0.2, (endSeconds ?? startSeconds + 3) - startSeconds);
            ffArgs = [
              '-ss', ffTime(startSeconds),
              '-t', String(clipDuration),
              '-i', inputPath,
              '-vf', `fps=${Math.min(30, Math.max(1, fps || 10))},scale=-2:720:flags=lanczos`,
              '-loop', '0',
              '-y', outFile,
            ];
          } else {
            ffArgs = [
              '-ss', ffTime(startSeconds),
              '-i', inputPath,
              '-frames:v', '1',
              '-y', outFile,
            ];
          }
        } else {
          outFile = path.join(outDir, outputName || `${baseName}-trim-${ts}.mp4`);
          ffArgs = ['-ss', ffTime(startSeconds), '-i', inputPath];
          if (endSeconds !== undefined && endSeconds > startSeconds) {
            ffArgs.push('-t', String(endSeconds - startSeconds));
          }
          ffArgs.push(...encodeVideo, ...encodeAudio, '-movflags', '+faststart', '-y', outFile);
        }

        return new Promise<{ success: boolean; path?: string; error?: string }>((resolve) => {
          const child = spawn(ffmpegBin, ffArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
          let stderr = '';
          child.stderr?.on('data', (d: Buffer) => {
            stderr += d.toString();
            if (mainWindow && !mainWindow.isDestroyed()) {
              const timeMatch = stderr.match(/time=(\d+:\d+:\d+\.\d+)/g);
              if (timeMatch && timeMatch.length > 0) {
                mainWindow.webContents.send('media-toolkit-progress', {
                  time: timeMatch[timeMatch.length - 1].replace('time=', ''),
                });
              }
            }
          });
          child.on('close', (code: number | null) => {
            if (code === 0) {
              resolve({ success: true, path: outFile });
            } else {
              resolve({ success: false, error: stderr.slice(-1200) });
            }
          });
          child.on('error', (err: Error) => {
            resolve({ success: false, error: err.message });
          });
        });
      } catch (err: any) {
        console.warn('media-toolkit-process error:', err);
        return { success: false, error: err.message };
      }
    }
  );

  ipcMain.handle('media-toolkit-open-output', async (_, filePath: string) => {
    shell.showItemInFolder(filePath);
  });

  ipcMain.handle('media-toolkit-open-folder', async () => {
    shell.openPath(getMediaToolkitOutDir());
  });
}

app.whenReady().then(() => {
  // Request microphone permission on macOS startup
  if (process.platform === 'darwin' && systemPreferences.askForMediaAccess) {
    systemPreferences.askForMediaAccess('microphone').catch((err) => {
      console.warn('Microphone permission request notice:', err);
    });
  }

  // Pre-configure default session so camera/mic permissions and WebAuthn cable are approved
  try {
    const dummyStore = new AppStore();
    const pm = new ProfileManager(dummyStore);
    pm.configureSession(session.defaultSession);
  } catch (e) {
    console.warn('defaultSession configure notice:', e);
  }

  // Register custom streamable protocol for in-app media playback (MP4/MP3)
  try {
    protocol.handle('akb-media', async (request) => {
      try {
        const parsed = new URL(request.url);
        let rawPath = parsed.searchParams.get('path');
        if (!rawPath) {
          rawPath = parsed.pathname.replace(/^\/+/, '');
        }
        let targetPath = rawPath || '';

        // Safe decode only if encoded
        try {
          if (targetPath.includes('%')) {
            targetPath = decodeURIComponent(targetPath);
          }
        } catch {}

        // Normalize Windows drive paths: e.g. "/C:/Users/..." -> "C:\Users\..."
        if (process.platform === 'win32') {
          targetPath = targetPath.replace(/^\/+/, '');
          targetPath = path.win32.normalize(targetPath);
        } else {
          if (!targetPath.startsWith('/')) {
            targetPath = '/' + targetPath;
          }
          targetPath = path.posix.normalize(targetPath);
        }

        if (!fs.existsSync(targetPath)) {
          return new Response('Media file not found: ' + targetPath, {
            status: 404,
            headers: { 'Access-Control-Allow-Origin': '*' },
          });
        }

        const stat = await fs.promises.stat(targetPath);
        const fileSize = stat.size;

        const ext = path.extname(targetPath).toLowerCase();
        let contentType = 'application/octet-stream';
        if (ext === '.mp4' || ext === '.m4v') {
          contentType = 'video/mp4';
        } else if (ext === '.mp3') {
          contentType = 'audio/mpeg';
        } else if (ext === '.webm') {
          contentType = 'video/webm';
        } else if (ext === '.ogg') {
          contentType = 'audio/ogg';
        } else if (ext === '.wav') {
          contentType = 'audio/wav';
        } else if (ext === '.m4a' || ext === '.aac') {
          contentType = 'audio/mp4';
        }

        const rangeHeader = request.headers.get('range');
        if (rangeHeader) {
          const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
          if (match) {
            const start = parseInt(match[1], 10);
            const end = match[2] ? parseInt(match[2], 10) : fileSize - 1;

            if (start >= fileSize || end >= fileSize || start > end) {
              return new Response(null, {
                status: 416,
                headers: {
                  'Content-Range': `bytes */${fileSize}`,
                  'Accept-Ranges': 'bytes',
                  'Access-Control-Allow-Origin': '*',
                },
              });
            }

            const chunkSize = end - start + 1;
            const nodeStream = fs.createReadStream(targetPath, { start, end });
            const webStream = Readable.toWeb(nodeStream);

            return new Response(webStream as any, {
              status: 206,
              statusText: 'Partial Content',
              headers: {
                'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunkSize.toString(),
                'Content-Type': contentType,
                'Access-Control-Allow-Origin': '*',
              },
            });
          }
        }

        // Full file stream
        const nodeStream = fs.createReadStream(targetPath);
        const webStream = Readable.toWeb(nodeStream);

        return new Response(webStream as any, {
          status: 200,
          headers: {
            'Accept-Ranges': 'bytes',
            'Content-Length': fileSize.toString(),
            'Content-Type': contentType,
            'Access-Control-Allow-Origin': '*',
          },
        });
      } catch (err: any) {
        console.warn('akb-media stream error:', err);
        return new Response(err?.message || 'Media stream error', {
          status: 500,
          headers: { 'Access-Control-Allow-Origin': '*' },
        });
      }
    });
  } catch (err) {
    console.warn('akb-media protocol registration notice:', err);
  }

  setupIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('will-quit', () => {
  stopAndroidMirror();
  app.setBadgeCount(0);
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  stopAndroidMirror();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
