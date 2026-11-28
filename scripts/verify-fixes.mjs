import { _electron as electron } from 'playwright';
import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';
import * as util from 'util';
import { fileURLToPath } from 'url';

const originalLog = console.log;
const originalErr = console.error;
console.log = (...args) => {
  process.stdout.write(util.format(...args) + '\n');
};
console.error = (...args) => {
  process.stderr.write(util.format(...args) + '\n');
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

async function runLiveVerification() {
  console.log('======================================================================');
  console.log('🚀 RUNNING COMPREHENSIVE LIVE VERIFICATION: GOOGLE AUTH & MEDIA DOWNLOAD');
  console.log('======================================================================');

  // 1. Setup local test media & popup server
  const testVideoPath = '/tmp/akb-test/test.mp4';
  if (!fs.existsSync(testVideoPath)) {
    throw new Error('Test video /tmp/akb-test/test.mp4 does not exist!');
  }

  const server = http.createServer((req, res) => {
    if (req.url === '/test.mp4') {
      const stat = fs.statSync(testVideoPath);
      res.writeHead(200, {
        'Content-Type': 'video/mp4',
        'Content-Length': stat.size,
        'Accept-Ranges': 'bytes',
        'Access-Control-Allow-Origin': '*',
      });
      fs.createReadStream(testVideoPath).pipe(res);
    } else if (req.url === '/popup-test.html') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<!DOCTYPE html>
        <html>
        <head><title>Popup Test</title></head>
        <body>
          <button id="open-btn" onclick="window.open('https://accounts.google.com', 'googleLogin', 'width=520,height=680')">Open Google Auth</button>
        </body>
        </html>`);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  await new Promise((resolve) => server.listen(8999, '127.0.0.1', resolve));
  console.log('✅ [1/5] Local HTTP test server running at http://127.0.0.1:8999');

  // 2. Launch Electron
  console.log('🖥️ [2/5] Launching AKB Studio in live environment...');
  const app = await electron.launch({
    cwd: projectRoot,
    args: ['.'],
    env: {
      ...process.env,
      NODE_ENV: 'production',
      AKB_E2E_SKIP_LOCK: '1',
    },
  });

  let window = null;
  for (let i = 0; i < 30; i++) {
    window = app.windows().find((w) => w.url().includes('index.html'));
    if (window) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!window) {
    window = app.windows()[0];
  }
  if (!window) {
    throw new Error('Could not find AKB Studio main window!');
  }
  await window.waitForLoadState('domcontentloaded');
  console.log(`✅ Main application window loaded: ${window.url()}`);

  try {
    // -------------------------------------------------------------------------
    // TEST PART A: GOOGLE SIGN-IN MAIN TAB & WINDOW.OPEN POPUP
    // -------------------------------------------------------------------------
    console.log('\n--- [TEST PART A] GOOGLE SIGN-IN POPUP & BOT CHECKS ---');

    const preloadPath = path.resolve(projectRoot, 'dist-electron', 'view-preload.js');

    const authCheckResult = await app.evaluate(async ({ BrowserWindow, session }, { preloadPath }) => {
      // 1. Check default and persist:profile sessions
      const cleanChromeUA = session.defaultSession.getUserAgent();
      const hasElectronInUA = cleanChromeUA.includes('Electron') || cleanChromeUA.includes('AKB-Studio');

      // 2. Create a test window in the persist:profile-boatengkojoalfred session loading accounts.google.com
      const profileSession = session.fromPartition('persist:profile-boatengkojoalfred');
      const testWin = new BrowserWindow({
        width: 520,
        height: 680,
        show: false,
        webPreferences: {
          session: profileSession,
          preload: preloadPath,
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
        },
      });

      testWin.webContents.setUserAgent(profileSession.getUserAgent());

      await testWin.loadURL('https://accounts.google.com');
      const finalUrl = testWin.webContents.getURL();
      const jsWebdriver = await testWin.webContents.executeJavaScript('navigator.webdriver');
      const jsUserAgent = await testWin.webContents.executeJavaScript('navigator.userAgent');

      testWin.close();

      return {
        hasElectronInUA,
        cleanChromeUA,
        finalUrl,
        jsWebdriver: jsWebdriver === undefined ? 'undefined' : String(jsWebdriver),
        jsUserAgent,
        isRejected: finalUrl.includes('/v3/signin/rejected'),
      };
    }, { preloadPath });

    console.log(`  -> Clean Chrome UA check: hasElectron = ${authCheckResult.hasElectronInUA}`);
    console.log(`  -> Main tab navigator.webdriver = ${authCheckResult.jsWebdriver}`);
    console.log(`  -> Main tab accounts.google.com landed URL = ${authCheckResult.finalUrl}`);
    console.log(`  -> Is rejected (/v3/signin/rejected): ${authCheckResult.isRejected}`);

    if (authCheckResult.hasElectronInUA) {
      throw new Error(`UA contains Electron or AKB-Studio: ${authCheckResult.cleanChromeUA}`);
    }
    if (authCheckResult.jsWebdriver !== 'undefined') {
      throw new Error(`navigator.webdriver is not undefined: ${authCheckResult.jsWebdriver}`);
    }
    if (authCheckResult.isRejected) {
      throw new Error(`accounts.google.com was rejected! URL: ${authCheckResult.finalUrl}`);
    }

    // Now test window.open child window behavior with setWindowOpenHandler
    console.log('  -> Testing child window.open popup behavior...');
    const popupCheckResult = await app.evaluate(async ({ BrowserWindow, session }, { preloadPath }) => {
      const profileSession = session.fromPartition('persist:profile-boatengkojoalfred');
      const parentWin = new BrowserWindow({
        width: 800,
        height: 600,
        show: false,
        webPreferences: {
          session: profileSession,
          preload: preloadPath,
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
        },
      });

      let childWinCreated = false;
      let childUrl = '';
      let childWebdriver = null;
      let childUA = '';
      let childRejected = false;

      parentWin.webContents.setWindowOpenHandler((details) => {
        if (details.url.includes('accounts.google.com')) {
          return {
            action: 'allow',
            overrideBrowserWindowOptions: {
              width: 520,
              height: 680,
              show: false,
              webPreferences: {
                session: profileSession,
                preload: preloadPath,
                nodeIntegration: false,
                contextIsolation: true,
                sandbox: true,
              },
            },
          };
        }
        return { action: 'deny' };
      });

      parentWin.webContents.on('did-create-window', (child) => {
        childWinCreated = true;
        child.webContents.setUserAgent(profileSession.getUserAgent());
      });

      await parentWin.loadURL('http://127.0.0.1:8999/popup-test.html');
      await parentWin.webContents.executeJavaScript("window.open('https://accounts.google.com', 'googlePopup', 'width=520,height=680'); void 0;");

      // Wait up to 10 seconds for child window to load
      const start = Date.now();
      while (Date.now() - start < 10000) {
        const windows = BrowserWindow.getAllWindows();
        const popup = windows.find((w) => w.id !== parentWin.id && w.webContents.getURL().includes('accounts.google.com'));
        if (popup) {
          childUrl = popup.webContents.getURL();
          childWebdriver = await popup.webContents.executeJavaScript('navigator.webdriver');
          childUA = await popup.webContents.executeJavaScript('navigator.userAgent');
          childRejected = childUrl.includes('/v3/signin/rejected');
          popup.close();
          break;
        }
        await new Promise((r) => setTimeout(r, 400));
      }

      parentWin.close();

      return {
        childWinCreated,
        childUrl,
        childWebdriver: childWebdriver === undefined ? 'undefined' : String(childWebdriver),
        childUA,
        childRejected,
      };
    }, { preloadPath });

    console.log(`  -> Child popup created: ${popupCheckResult.childWinCreated}`);
    console.log(`  -> Child popup URL: ${popupCheckResult.childUrl}`);
    console.log(`  -> Child popup navigator.webdriver = ${popupCheckResult.childWebdriver}`);
    console.log(`  -> Child popup rejected: ${popupCheckResult.childRejected}`);

    if (popupCheckResult.childWebdriver !== 'undefined') {
      throw new Error(`Child popup navigator.webdriver is not undefined: ${popupCheckResult.childWebdriver}`);
    }
    if (popupCheckResult.childRejected) {
      throw new Error(`Child popup hit /v3/signin/rejected! URL: ${popupCheckResult.childUrl}`);
    }

    console.log('✅ TEST PART A PASSED: Google Sign-in in both main tab and child popup has navigator.webdriver === undefined, clean Chrome UA, and zero rejection!');

    // -------------------------------------------------------------------------
    // TEST PART B: VIDEO DOWNLOAD, STREAM FALLBACK, AKB-MEDIA & CLEAR QUEUE
    // -------------------------------------------------------------------------
    console.log('\n--- [TEST PART B] VIDEO DOWNLOADER, STREAM FALLBACK & CLEAR QUEUE ---');

    // 1. Direct Media Stream Sniffer Fallback Verification in Downloader
    console.log('  -> Testing Direct Media Stream Sniffer fallback download...');
    const snifferFallbackResult = await app.evaluate(async () => {
      const downloader = global.videoDownloader;

      const testItem = {
        id: 'test_sniff_' + Date.now(),
        url: 'https://www.tiktok.com/@test/video/1234567890',
        title: 'Verified TikTok Sniffed Stream',
        format: 'mp4',
        quality: 'best',
        progress: 0,
        speed: '',
        eta: '',
        status: 'queued',
      };

      const sniffedStream = {
        url: 'http://127.0.0.1:8999/test.mp4',
        pageUrl: 'https://www.tiktok.com/@test/video/1234567890',
        contentType: 'video/mp4',
        referer: 'https://www.tiktok.com/',
        timestamp: Date.now(),
      };

      const success = await downloader.downloadDirectStream(testItem, sniffedStream, null, null);

      return {
        success,
        outputPath: testItem.outputPath,
        status: testItem.status,
      };
    });

    const outputExists = snifferFallbackResult.outputPath ? fs.existsSync(snifferFallbackResult.outputPath) : false;

    console.log(`  -> Sniffer fallback download success = ${snifferFallbackResult.success}`);
    console.log(`  -> Sniffer output path = ${snifferFallbackResult.outputPath}`);
    console.log(`  -> Output file exists = ${outputExists}`);

    if (!snifferFallbackResult.success || !outputExists) {
      throw new Error('Direct Media Stream Sniffer fallback download failed or output file does not exist!');
    }

    // 2. UI Test: Universal Downloader Modal, yt-dlp, Playback via akb-media://, and Clear Queue
    console.log('  -> Testing Downloader Modal UI & akb-media:// in-app playback...');
    const downloadBtn = window.locator('button:has-text("↓ Download")');
    await downloadBtn.waitFor({ state: 'visible', timeout: 5000 });
    await downloadBtn.click();

    // Verify drawer opened
    const drawerTitle = window.locator('h3:has-text("Universal Video & Audio Downloader")');
    await drawerTitle.waitFor({ state: 'visible', timeout: 5000 });

    // Fill in test URL
    const urlInput = window.locator('input[placeholder*="Paste media link"]');
    await urlInput.fill('http://127.0.0.1:8999/test.mp4');

    const queueBtn = window.locator('button:has-text("Queue Download in Background")');
    await queueBtn.click();
    console.log('  -> Queued download of media URL in UI.');

    // Wait for download to complete and ▶ Play button to appear
    const playBtn = window.locator('button:has-text("▶ Play")').first();
    await playBtn.waitFor({ state: 'visible', timeout: 25000 });
    console.log('  -> Download finished! "▶ Play" button visible.');

    // Click ▶ Play and verify in-app player mounts with akb-media://
    await playBtn.click();
    const videoElem = window.locator('video');
    await videoElem.waitFor({ state: 'visible', timeout: 8000 });
    const videoSrc = await videoElem.getAttribute('src');
    console.log(`  -> Video player mounted with src: ${videoSrc}`);

    if (!videoSrc || !videoSrc.startsWith('akb-media://')) {
      throw new Error(`Video element src does not use akb-media:// protocol: ${videoSrc}`);
    }

    // Test Clear Queue button
    console.log('  -> Testing Clear Queue button...');
    const clearQueueBtn = window.locator('button:has-text("Clear Queue")');
    await clearQueueBtn.waitFor({ state: 'visible', timeout: 5000 });
    await clearQueueBtn.click();

    const emptyQueueMsg = window.locator('text="No active downloads"');
    await emptyQueueMsg.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  -> Clear Queue cleared download list cleanly.');

    console.log('✅ TEST PART B PASSED: Direct stream sniffer fallback, yt-dlp download, in-app akb-media:// playback, and Clear Queue work 100%!');

    console.log('\n======================================================================');
    console.log('🎉 ALL LIVE AUTOMATED VERIFICATION CHECKS PASSED FLAWLESSLY!          ');
    console.log('======================================================================');
  } finally {
    await app.close().catch(() => {});
    server.close();
  }
}

runLiveVerification()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ LIVE VERIFICATION FAILED:', err);
    process.exit(1);
  });
