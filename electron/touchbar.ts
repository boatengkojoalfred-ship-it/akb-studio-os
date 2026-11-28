import { TouchBar, BrowserWindow } from 'electron';

const { TouchBarButton, TouchBarSpacer, TouchBarLabel } = TouchBar;

export function createStudioTouchBar(
  window: BrowserWindow,
  handlers: {
    onHome: () => void;
    onBack: () => void;
    onForward: () => void;
    onReload: () => void;
    onDownload: () => void;
    onToggleTheme: () => void;
    onLock: () => void;
  }
): TouchBar {
  const homeBtn = new TouchBarButton({
    label: '⚡ Studio',
    backgroundColor: '#10b981',
    click: handlers.onHome,
  });

  const backBtn = new TouchBarButton({
    label: '◀',
    click: handlers.onBack,
  });

  const forwardBtn = new TouchBarButton({
    label: '▶',
    click: handlers.onForward,
  });

  const reloadBtn = new TouchBarButton({
    label: '⟳',
    click: handlers.onReload,
  });

  const downloadBtn = new TouchBarButton({
    label: '⬇ Download Video',
    backgroundColor: '#0284c7',
    click: handlers.onDownload,
  });

  const themeBtn = new TouchBarButton({
    label: '☀️/🌙 Theme',
    click: handlers.onToggleTheme,
  });

  const lockBtn = new TouchBarButton({
    label: '🔒 Lock',
    backgroundColor: '#e11d48',
    click: handlers.onLock,
  });

  const touchBar = new TouchBar({
    items: [
      homeBtn,
      new TouchBarSpacer({ size: 'small' }),
      backBtn,
      forwardBtn,
      reloadBtn,
      new TouchBarSpacer({ size: 'flexible' }),
      downloadBtn,
      new TouchBarSpacer({ size: 'flexible' }),
      themeBtn,
      new TouchBarSpacer({ size: 'small' }),
      lockBtn,
    ],
  });

  return touchBar;
}
