import { webFrame, ipcRenderer } from 'electron';

// Main world injection to remove navigator.webdriver and match genuine desktop Chrome
try {
  webFrame.executeJavaScriptInIsolatedWorld(0, [
    { code: 'delete Object.getPrototypeOf(navigator).webdriver;' },
  ]);
} catch (e) {}

try {
  webFrame.executeJavaScript('delete Object.getPrototypeOf(navigator).webdriver;');
} catch (e) {}

try {
  delete (Object.getPrototypeOf(navigator) as any).webdriver;
} catch (e) {}

// Bridge for Google Sign-In & Chrome Session Sync overlay in webviews
window.addEventListener('message', async (event) => {
  if (!event.data) return;
  if (event.data.type === 'AKB_OPEN_SYSTEM_CHROME') {
    ipcRenderer.invoke('open-system-chrome', event.data.url || 'https://accounts.google.com/ServiceLogin?continue=https://mail.google.com');
  } else if (event.data.type === 'AKB_SYNC_CHROME_SESSION') {
    try {
      const res = await ipcRenderer.invoke('sync-chrome-session', event.data.payload);
      if (res?.success) {
        window.location.href = event.data.payload?.targetUrl || 'https://mail.google.com';
      }
    } catch (e) {
      console.warn('Error invoking sync-chrome-session from view-preload:', e);
    }
  }
});
