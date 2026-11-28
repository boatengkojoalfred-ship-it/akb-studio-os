import { _electron as electron } from 'playwright';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

async function testGmailSignIn() {
  console.log('======================================================================');
  console.log('🚀 LIVE PLAYWRIGHT VERIFICATION: GMAIL "SIGN IN" FLOW IN AKB STUDIO');
  console.log('======================================================================');

  console.log('1. Launching AKB Studio app with Playwright...');
  const app = await electron.launch({
    cwd: projectRoot,
    args: ['.'],
    env: {
      ...process.env,
      NODE_ENV: 'production',
      AKB_E2E_SKIP_LOCK: '1',
    },
  });

  const win = await app.firstWindow();
  await win.waitForLoadState('domcontentloaded');
  console.log('   Main window loaded.');

  try {
    console.log('2. Creating tab for https://workspace.google.com/intl/en-US/gmail/ ...');
    const result = await app.evaluate(async () => {
      const vm = global.viewsManager;
      if (!vm) throw new Error('global.viewsManager not available');

      // Create a tab with profile boatengkojoalfred
      const tab = vm.createTab('boatengkojoalfred', 'https://workspace.google.com/intl/en-US/gmail/');
      vm.activateTab(tab.id);

      const wc = tab.view.webContents;

      // Wait for page to finish loading
      await new Promise((resolve) => {
        if (!wc.isLoading()) return resolve(true);
        const onStop = () => {
          wc.removeListener('did-stop-loading', onStop);
          resolve(true);
        };
        wc.on('did-stop-loading', onStop);
        setTimeout(resolve, 15000);
      });

      const initialUrl = wc.getURL();

      // Find and click the exact "Sign in" button
      const clickInfo = await wc.executeJavaScript(`
        (() => {
          const links = Array.from(document.querySelectorAll('a'));
          // Look for Sign in link/button specifically
          const btn = links.find(a => {
            const text = (a.textContent || '').trim().toLowerCase();
            const label = (a.getAttribute('aria-label') || '').toLowerCase();
            const href = a.href || '';
            return (
              text === 'sign in' ||
              label === 'sign into gmail' ||
              (label.includes('sign into gmail') && !href.includes('signup')) ||
              (href.includes('accounts.google.com/AccountChooser') || (href.includes('ServiceLogin') && !href.includes('signup')))
            );
          });
          if (btn) {
            const href = btn.href;
            btn.click();
            return { clicked: true, href, text: btn.textContent.trim() };
          }
          return { clicked: false, href: null, text: null };
        })()
      `);

      // Wait for active tab to navigate to accounts.google.com and render the sign in page
      const startTime = Date.now();
      let landedUrl = '';
      let inputFound = false;
      let inputDetails = null;
      let jsWebdriver = null;

      while (Date.now() - startTime < 20000) {
        landedUrl = wc.getURL() || '';
        if (landedUrl.includes('accounts.google.com')) {
          try {
            inputDetails = await wc.executeJavaScript(`
              (() => {
                const emailInput = document.querySelector('input[type="email"], input[name="identifier"], #identifierId, input[type="text"]');
                if (emailInput) {
                  return {
                    found: true,
                    type: emailInput.type,
                    name: emailInput.name,
                    id: emailInput.id,
                    visible: emailInput.offsetParent !== null || window.getComputedStyle(emailInput).display !== 'none'
                  };
                }
                return { found: false };
              })()
            `);
            if (inputDetails && inputDetails.found) {
              inputFound = true;
              jsWebdriver = await wc.executeJavaScript('navigator.webdriver');
              break;
            }
          } catch (e) {
            // Wait for DOM to stabilize
          }
        }
        await new Promise((r) => setTimeout(r, 400));
      }

      return {
        initialUrl,
        clickInfo,
        landedUrl,
        inputFound,
        inputDetails,
        jsWebdriver: jsWebdriver === undefined ? 'undefined' : String(jsWebdriver),
        isRejected: landedUrl.includes('/v3/signin/rejected'),
      };
    });

    console.log(`   Initial tab URL: ${result.initialUrl}`);
    console.log(`   Sign in button click: ${JSON.stringify(result.clickInfo)}`);
    console.log(`   Landed URL: ${result.landedUrl}`);
    console.log(`   Email input detected: ${result.inputFound}`);
    console.log(`   Input details: ${JSON.stringify(result.inputDetails)}`);
    console.log(`   navigator.webdriver: ${result.jsWebdriver}`);
    console.log(`   Is rejected (/v3/signin/rejected): ${result.isRejected}`);

    if (!result.clickInfo.clicked) {
      throw new Error('Could not find or click "Sign in" button on Gmail landing page!');
    }
    if (!result.landedUrl.includes('accounts.google.com')) {
      throw new Error(`Failed to navigate to accounts.google.com! Stuck on: ${result.landedUrl}`);
    }
    if (result.isRejected) {
      throw new Error(`accounts.google.com was rejected! URL: ${result.landedUrl}`);
    }
    if (!result.inputFound) {
      throw new Error('Email input box was not ready/found on accounts.google.com!');
    }
    if (result.jsWebdriver !== 'undefined') {
      throw new Error(`navigator.webdriver is detected: ${result.jsWebdriver}`);
    }

    console.log('======================================================================');
    console.log('✅ LIVE PLAYWRIGHT VERIFICATION PASSED:');
    console.log('   - "Sign in" button on Gmail landing page navigates active tab directly to accounts.google.com');
    console.log('   - Email input box is visibly loaded and ready');
    console.log('   - No rejection (/v3/signin/rejected)');
    console.log('   - navigator.webdriver is undefined (stealth passing)');
    console.log('======================================================================');
  } finally {
    await app.close();
  }
}

testGmailSignIn().catch((err) => {
  console.error('❌ Playwright verification failed:', err);
  process.exit(1);
});
