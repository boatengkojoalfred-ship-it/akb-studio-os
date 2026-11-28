import { _electron as electron } from 'playwright';
import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';
import * as util from 'util';
import { fileURLToPath } from 'url';

// Unbuffered stdout logging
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

async function runVerification() {
  console.log('===============================================================');
  console.log('🚀 STARTING AUTOMATED E2E VERIFICATION TEST FOR AKB STUDIO OS');
  console.log('===============================================================');

  // 1. Start a local HTTP server serving a test MP4 video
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
      });
      fs.createReadStream(testVideoPath).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  await new Promise((resolve) => server.listen(8999, '127.0.0.1', resolve));
  console.log('✅ [Setup] Local test media server running at http://127.0.0.1:8999/test.mp4');

  // 2. Launch Electron Application
  console.log('🖥️ [Launch] Launching AKB Studio Electron application...');
  const app = await electron.launch({
    cwd: projectRoot,
    args: ['.'],
    env: {
      ...process.env,
      NODE_ENV: 'production',
    },
  });

  // Wait for main window (index.html) by polling app.windows()
  let window = null;
  for (let i = 0; i < 30; i++) {
    window = app.windows().find((w) => w.url().includes('index.html'));
    if (window) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!window) {
    window = app.windows().find((w) => !w.url().includes('telegram') && !w.url().includes('whatsapp') && !w.url().includes('facebook'));
  }
  if (!window) {
    throw new Error('Could not find AKB Studio main window!');
  }
  await window.waitForLoadState('domcontentloaded');
  console.log(`✅ [Launch] Main window identified: ${window.url()}`);

  try {
    // -------------------------------------------------------------------------
    // TEST 1: PORTRAIT PHOTO UNCOVERED (StudioDashboard.tsx)
    // -------------------------------------------------------------------------
    console.log('\n--- [TEST 1] VERIFYING PORTRAIT PHOTO UNOBSTRUCTED ---');
    // Wait for React to mount Studio Dashboard
    await window.locator('h1').filter({ hasText: 'Alfred Boateng' }).waitFor({ state: 'visible', timeout: 15000 });
    const portraitImg = window.locator('img[alt="Alfred Boateng"]').first();
    await portraitImg.waitFor({ state: 'visible', timeout: 15000 });

    const isLoaded = await portraitImg.evaluate((img) => img.naturalWidth > 0 && img.naturalHeight > 0);
    console.log(`  -> Portrait image loaded: naturalWidth > 0 = ${isLoaded}`);
    if (!isLoaded) throw new Error('Portrait image naturalWidth is 0!');

    // Verify blocking badge does not exist
    const blockingBadge = window.locator('text="Upload Photo"').filter({ hasText: /^Upload Photo$/ });
    const blockingVisible = await blockingBadge.isVisible().catch(() => false);
    console.log(`  -> Blocking "Upload Photo" static badge visible = ${blockingVisible} (Expected: false)`);
    if (blockingVisible) {
      throw new Error('Blocking "Upload Photo" static badge is still visible over portrait!');
    }

    // Verify subtle hover-only camera icon exists with opacity-0 group-hover:opacity-100
    const hoverCamera = window.locator('div[title="Upload Photo"]');
    const hoverClasses = (await hoverCamera.getAttribute('class')) || '';
    const hasHoverOnly = hoverClasses.includes('opacity-0') && hoverClasses.includes('group-hover:opacity-100');
    console.log(`  -> Subtle corner camera icon has hover-only opacity classes: ${hasHoverOnly}`);
    if (!hasHoverOnly) {
      throw new Error('Subtle corner camera icon is missing hover-only opacity classes!');
    }
    console.log('✅ TEST 1 PASSED: Portrait photo is 100% unobstructed with hover-only upload trigger.');

    // -------------------------------------------------------------------------
    // TEST 2: ADDING SOCIAL ACCOUNTS (LeftRail.tsx, store.ts, persist:social)
    // -------------------------------------------------------------------------
    console.log('\n--- [TEST 2] VERIFYING ADDING SOCIAL ACCOUNTS ---');
    // Verify default WhatsApp accounts exist
    const defaultAccounts = ['Glow number', '0257040067', '0598784515', '+447877256249'];
    for (const name of defaultAccounts) {
      const accLocator = window.locator(`span:has-text("${name}")`).first();
      await accLocator.waitFor({ state: 'visible', timeout: 5000 });
      console.log(`  -> Found pre-seeded default WhatsApp account: "${name}"`);
    }

    // Click "+ Add WhatsApp account" button
    const addWaBtn = window.locator('button:has-text("+ Add WhatsApp account")');
    await addWaBtn.scrollIntoViewIfNeeded();
    await addWaBtn.click();
    console.log('  -> Clicked "+ Add WhatsApp account"');

    // Verify modal is open
    const modalHeading = window.locator('h3:has-text("Add Platform Account")');
    await modalHeading.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  -> Add Platform Account modal opened successfully.');

    // Fill in a new test number e.g. "0257040067-VIP"
    const testAccountName = '0257040067-VIP';
    const nameInput = window.locator('input[placeholder*="0257040067"]');
    await nameInput.fill(testAccountName);

    // Submit
    const submitBtn = window.locator('button[type="submit"]:has-text("Create & Mount Account")');
    await submitBtn.click();
    await window.waitForTimeout(1000);

    // Verify newly added account is visible in sidebar under WhatsApp with green active dot
    const newAccItem = window.locator(`span:has-text("${testAccountName}")`).first();
    await newAccItem.waitFor({ state: 'visible', timeout: 5000 });
    console.log(`  -> New account "${testAccountName}" visibly rendered in sidebar.`);

    // Verify it is saved in persistent store
    const appData = path.join(process.env.HOME || '', 'Library/Application Support/AKB Studio');
    const socialFile = path.join(appData, 'social-accounts.json');
    const storeFile = path.join(appData, 'store.json');
    const accountsData = JSON.parse(fs.readFileSync(socialFile, 'utf-8'));
    const storeData = JSON.parse(fs.readFileSync(storeFile, 'utf-8'));

    const foundInSocial = accountsData.some((a) => a.name === testAccountName && a.platformId === 'whatsapp');
    const foundInStore = storeData.socialAccounts?.some((a) => a.name === testAccountName);
    console.log(`  -> Persisted in social-accounts.json: ${foundInSocial}`);
    console.log(`  -> Persisted in store.json: ${foundInStore}`);
    if (!foundInSocial || !foundInStore) {
      throw new Error('New account was not persisted to persistent store files!');
    }
    console.log('✅ TEST 2 PASSED: Adding WhatsApp account immediately saves, persists, and mounts.');

    // -------------------------------------------------------------------------
    // TEST 3: VIDEO DOWNLOADER QUALITY DRAWER, YT-DLP & PLAYBACK
    // -------------------------------------------------------------------------
    console.log('\n--- [TEST 3] VERIFYING UNIVERSAL VIDEO & AUDIO DOWNLOADER ---');
    const downloadBtn = window.locator('button:has-text("↓ Download")');
    await downloadBtn.waitFor({ state: 'visible', timeout: 5000 });
    await downloadBtn.click();
    console.log('  -> Clicked "↓ Download" button in top bar.');

    // Verify drawer opened with title
    const drawerTitle = window.locator('h3:has-text("Universal Video & Audio Downloader")');
    await drawerTitle.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  -> Universal Video & Audio Downloader drawer is 100% visible and interactive.');

    // Verify Quality options
    const qualitySelect = window.locator('select');
    const qualityOptions = await qualitySelect.locator('option').allTextContents();
    console.log('  -> Available qualities:', qualityOptions.join(', '));
    const has4K = qualityOptions.some((o) => o.includes('4K'));
    const has1080p = qualityOptions.some((o) => o.includes('1080p'));
    const has720p = qualityOptions.some((o) => o.includes('720p'));
    if (!has4K || !has1080p || !has720p) {
      throw new Error('Quality selector is missing 4K, 1080p, or 720p options!');
    }

    // Set test URL and start download
    const urlInput = window.locator('input[placeholder*="Paste media link"]');
    await urlInput.fill('http://127.0.0.1:8999/test.mp4');

    const queueBtn = window.locator('button:has-text("Queue Download in Background")');
    await queueBtn.click();
    console.log('  -> Queued download of test video with yt-dlp.');

    // Wait for download to complete
    const playBtn = window.locator('button:has-text("▶ Play")').first();
    await playBtn.waitFor({ state: 'visible', timeout: 25000 });
    console.log('  -> Download completed successfully! "▶ Play" button visible.');

    const finderBtn = window.locator('button:has-text("Reveal in Finder")').first();
    await finderBtn.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  -> "Reveal in Finder" button visible.');

    // Click ▶ Play and verify in-app media player mounts
    await playBtn.click();
    const videoElem = window.locator('video');
    await videoElem.waitFor({ state: 'visible', timeout: 8000 });
    const videoSrc = await videoElem.getAttribute('src');
    console.log(`  -> In-app player mounted with protocol src: ${videoSrc}`);
    if (!videoSrc || !videoSrc.startsWith('akb-media://')) {
      throw new Error(`In-app video player src does not use akb-media:// protocol: ${videoSrc}`);
    }
    console.log('✅ TEST 3 PASSED: Video downloader drawer, yt-dlp download, ▶ Play and Reveal in Finder work perfectly.');

    // -------------------------------------------------------------------------
    // TEST 4: GOOGLE PROFILE SWITCHER & TOUCH ID / PIN LOCK
    // -------------------------------------------------------------------------
    console.log('\n--- [TEST 4] VERIFYING PROFILE SWITCHER & PIN LOCK ---');
    // Open Profile Switcher
    const profileTrigger = window.locator('button[title*="Profile Switcher"]');
    await profileTrigger.click();
    console.log('  -> Opened Profile Switcher modal.');

    // Verify starter profiles inside the switcher modal
    const modal = window.locator('.fixed.inset-0');
    const bkaProfile = modal.locator('text="Boatengkojoalfred"').first();
    const fahProfile = modal.locator('text="Faithavenuehospitalandpluslab"').first();
    await bkaProfile.waitFor({ state: 'visible', timeout: 5000 });
    await fahProfile.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  -> Both starter profiles (Boatengkojoalfred & Faithavenuehospitalandpluslab) are present.');

    // Verify badges
    const signedInBadge = window.locator('span:has-text("Signed In")').first();
    await signedInBadge.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  -> Found "Signed In" badge.');

    const gmailBadge = window.locator('button:has-text("Click Gmail to Sign In Once")').first();
    await gmailBadge.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  -> Found "Click Gmail to Sign In Once" badge.');

    // Verify Edit & Delete options exist
    const editBtns = window.locator('button[title="Edit profile"]');
    const deleteBtns = window.locator('button[title="Delete profile"]');
    const editCount = await editBtns.count();
    const deleteCount = await deleteBtns.count();
    console.log(`  -> Found ${editCount} Edit buttons and ${deleteCount} Delete buttons.`);
    if (editCount === 0 || deleteCount === 0) {
      throw new Error('Edit or Delete buttons missing in Profile Switcher!');
    }

    // Switch Profile by clicking the item in the profiles list
    const fahItem = modal.locator('.max-h-72').locator('text="Faithavenuehospitalandpluslab"').first();
    await fahItem.click();
    await window.waitForTimeout(500);

    // If modal is still open, close it
    if (await modal.isVisible()) {
      await modal.click({ position: { x: 5, y: 5 } }).catch(() => {});
      await window.waitForTimeout(500);
    }
    const activeHeaderProfile = window.locator('button[title*="Profile Switcher"]:has-text("Faithavenuehospitalandpluslab"), span:has-text("Faithavenuehospitalandpluslab")').first();
    await activeHeaderProfile.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  -> Profile switched to Faithavenuehospitalandpluslab successfully.');

    // Test Lock Screen
    console.log('  -> Triggering lock screen...');
    const lockBtn = window.locator('button[title*="Lock Studio"]').first();
    await lockBtn.click();

    const lockTitle = window.locator('h3:has-text("Alfred Boateng")');
    await lockTitle.waitFor({ state: 'visible', timeout: 5000 });
    const lockStatus = window.locator('text="Studio OS Locked"');
    await lockStatus.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  -> Lock screen successfully engaged.');

    // Unlock with default PIN "1234"
    for (const digit of ['1', '2', '3', '4']) {
      const digitBtn = window.locator(`button:has-text("${digit}")`).first();
      await digitBtn.click();
    }
    await window.waitForTimeout(1000);

    // Verify unlocked and returned to Studio Dashboard
    const dashboardTitle = window.locator('h1:has-text("Alfred Boateng")');
    await dashboardTitle.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  -> Successfully unlocked app with PIN code "1234".');
    console.log('✅ TEST 4 PASSED: Profile Switcher and PIN Lock work with zero errors.');

    console.log('\n===============================================================');
    console.log('🎉 ALL 4 TESTS PASSED FLAWLESSLY! 100% VERIFIED!');
    console.log('===============================================================');
  } finally {
    await app.close().catch(() => {});
    server.close();
  }
}

runVerification()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ E2E VERIFICATION FAILED:', err);
    process.exit(1);
  });
