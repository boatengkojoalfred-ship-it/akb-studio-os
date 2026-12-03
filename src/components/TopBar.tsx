import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Home,
  Plus,
  X,
  Lock,
  Search,
  Download,
  Columns,
  Sun,
  Moon,
  Shield,
  Loader2,
  ChevronDown,
  Star,
  Globe,
  FolderPlus,
  Check,
  Camera,
  FileText,
  FileSpreadsheet,
  ReceiptText,
  Boxes,
  Mic,
  Film,
  Image as ImageIcon,
  Palette,
  Settings,
} from 'lucide-react';
import { Profile, TabInfo, DownloadProgress, Bookmark } from '../types';

interface TopBarProps {
  tabs: TabInfo[];
  activeTabId: string | null;
  activeProfile: Profile;
  heroPortrait?: string;
  theme: 'emerald' | 'cobalt' | 'amber' | 'crimson' | 'violet' | 'daylight';
  isSplitScreen: boolean;
  activeDownload?: DownloadProgress | null;
  isDownloaderOpen?: boolean;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: (url?: string) => void;
  onHomeClick: () => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onNavigate: (url: string) => void;
  onToggleSplitScreen: () => void;
  onToggleTheme: () => void;
  onSelectTheme?: (t: 'emerald' | 'cobalt' | 'amber' | 'crimson' | 'violet' | 'daylight') => void;
  onOpenProfileSwitcher: () => void;
  onOpenDownloader: (url?: string) => void;
  onToggleDownloader: () => void;
  onLockApp: () => void;
  onOpenSettings?: () => void;
  onOpenCapture?: () => void;
  onOpenCommandPalette?: () => void;
  onShieldPopoverChange?: (isOpen: boolean) => void;
  activeAppId?: string | null;
  onOpenPdfSuite?: () => void;
  onOpenStudioSheets?: () => void;
  onOpenStudioInvoices?: () => void;
  onOpenOpenSourceHub?: () => void;
  onOpenDictation?: () => void;
  onOpenMediaStudio?: () => void;
  onOpenPhotoStudio?: () => void;
  onOpenArtCraftStudio?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  tabs,
  activeTabId,
  activeProfile,
  heroPortrait,
  theme,
  isSplitScreen,
  activeDownload,
  isDownloaderOpen,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onHomeClick,
  onBack,
  onForward,
  onReload,
  onNavigate,
  onToggleSplitScreen,
  onToggleTheme,
  onSelectTheme,
  onOpenProfileSwitcher,
  onOpenDownloader,
  onToggleDownloader,
  onLockApp,
  onOpenSettings,
  onOpenCapture,
  onOpenCommandPalette,
  onShieldPopoverChange,
  activeAppId,
  onOpenPdfSuite,
  onOpenStudioSheets,
  onOpenStudioInvoices,
  onOpenOpenSourceHub,
  onOpenDictation,
  onOpenMediaStudio,
  onOpenPhotoStudio,
  onOpenArtCraftStudio,
}) => {
  const activeTab = tabs.find((t) => t.id === activeTabId);
  const [addressInput, setAddressInput] = useState('');

  // Bookmarks State
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [isBookmarksBarVisible, setIsBookmarksBarVisible] = useState<boolean>(true);

  // Toggle Bookmarks Bar shortcut (Cmd+Shift+B / Ctrl+Shift+B)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === 'b' || e.key === 'B')) {
        e.preventDefault();
        setIsBookmarksBarVisible((prev) => {
          const next = !prev;
          if (window.akbStudio?.setBookmarksVisible) {
            window.akbStudio.setBookmarksVisible(next);
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (window.akbStudio?.setBookmarksVisible) {
      window.akbStudio.setBookmarksVisible(isBookmarksBarVisible);
    }
  }, [isBookmarksBarVisible]);

  // Ad Blocker State
  const [blockedAdsCount, setBlockedAdsCount] = useState<number>(0);
  const [isAdBlockEnabled, setIsAdBlockEnabled] = useState<boolean>(true);
  const [isShieldPopoverOpen, setIsShieldPopoverOpen] = useState<boolean>(false);
  const [isSyncingGoogle, setIsSyncingGoogle] = useState<boolean>(false);
  const shieldRef = useRef<HTMLDivElement>(null);

  const handleSyncGoogleSession = async () => {
    setIsSyncingGoogle(true);
    try {
      if (window.akbStudio?.syncChromeSession) {
        const res = await window.akbStudio.syncChromeSession(activeProfile.id);
        if (res?.success) {
          onNavigate('https://mail.google.com');
        }
      }
    } catch (err) {
      console.warn('Sync error from TopBar:', err);
    } finally {
      setIsSyncingGoogle(false);
    }
  };

  // Load Bookmarks & Ad Block count whenever active profile changes
  useEffect(() => {
    let isMounted = true;

    async function loadProfileData() {
      if (!window.akbStudio) return;

      try {
        const [bms, count, enabled] = await Promise.all([
          window.akbStudio.getBookmarks ? window.akbStudio.getBookmarks(activeProfile.id) : Promise.resolve([]),
          window.akbStudio.getBlockedAdsCount ? window.akbStudio.getBlockedAdsCount(activeProfile.id) : Promise.resolve(0),
          window.akbStudio.isAdBlockerEnabled ? window.akbStudio.isAdBlockerEnabled(activeProfile.id) : Promise.resolve(true),
        ]);

        if (isMounted) {
          setBookmarks(bms || []);
          setBlockedAdsCount(count || 0);
          setIsAdBlockEnabled(enabled !== false);
        }
      } catch (err) {
        console.warn('loadProfileData notice:', err);
      }
    }

    loadProfileData();

    // Listen for live ad block count increments
    if (window.akbStudio?.onAdBlockCountUpdated) {
      const unsub = window.akbStudio.onAdBlockCountUpdated((data) => {
        if (data.profileId === activeProfile.id) {
          setBlockedAdsCount(data.count);
        }
      });
      return () => {
        isMounted = false;
        unsub();
      };
    }

    return () => {
      isMounted = false;
    };
  }, [activeProfile.id]);

  // Close shield popover on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (shieldRef.current && !shieldRef.current.contains(e.target as Node)) {
        setIsShieldPopoverOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Notify ViewsManager whenever the Shield dropdown popover opens or closes
  useEffect(() => {
    if (onShieldPopoverChange) {
      onShieldPopoverChange(isShieldPopoverOpen);
    }
    if (window.akbStudio && typeof window.akbStudio.setShieldOpen === 'function') {
      window.akbStudio.setShieldOpen(isShieldPopoverOpen);
    }
  }, [isShieldPopoverOpen, onShieldPopoverChange]);

  useEffect(() => {
    if (activeTab) {
      if (activeTab.url.startsWith('file:') && activeTab.url.includes('akb-offline-')) {
        const match = activeTab.url.match(/akb-offline-([a-zA-Z0-9_-]+)\.html/);
        setAddressInput(match ? `akb://offline/${match[1]}` : activeTab.url);
      } else if (activeTab.url.startsWith('data:text/html')) {
        setAddressInput('akb://offline');
      } else {
        setAddressInput(activeTab.url);
      }
    } else {
      setAddressInput('');
    }
  }, [activeTab?.url, activeTabId]);

  const handleAddressSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addressInput.trim()) return;
    onNavigate(addressInput.trim());
  };

  const isVideoDownloadable = (url: string) => {
    if (!url) return false;
    const lower = url.toLowerCase();
    return (
      lower.includes('youtube.com') ||
      lower.includes('youtu.be') ||
      lower.includes('tiktok.com') ||
      lower.includes('instagram.com') ||
      lower.includes('facebook.com') ||
      lower.includes('fb.watch') ||
      lower.includes('twitter.com') ||
      lower.includes('x.com') ||
      lower.includes('pinterest.com') ||
      lower.includes('snapchat.com') ||
      lower.includes('vimeo.com') ||
      lower.includes('.mp4') ||
      lower.includes('.m3u8')
    );
  };

  const hasDownloadCandidate = activeTab ? isVideoDownloadable(activeTab.url) : false;
  const isCurrentlyDownloading =
    activeDownload &&
    (activeDownload.status === 'downloading' ||
      activeDownload.status === 'converting' ||
      activeDownload.status === 'queued');

  // Bookmark handlers
  const isCurrentUrlBookmarked = activeTab && bookmarks.some((b) => b.url === activeTab.url);

  const handleToggleBookmark = async () => {
    if (!activeTab || !activeTab.url || !window.akbStudio) return;

    if (isCurrentUrlBookmarked) {
      const ok = await window.akbStudio.removeBookmark(activeProfile.id, activeTab.url);
      if (ok) {
        setBookmarks((prev) => prev.filter((b) => b.url !== activeTab.url));
      }
    } else {
      const created = await window.akbStudio.addBookmark(activeProfile.id, {
        title: activeTab.title || 'Bookmark',
        url: activeTab.url,
        favicon: activeTab.favicon,
      });
      if (created) {
        setBookmarks((prev) => [...prev, created]);
      }
    }
  };

  const handleDeleteBookmark = async (id: string) => {
    if (!window.akbStudio) return;
    const ok = await window.akbStudio.removeBookmark(activeProfile.id, id);
    if (ok) {
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
    }
  };

  const handleToggleAdBlocker = async () => {
    if (!window.akbStudio) return;
    const nextState = !isAdBlockEnabled;
    setIsAdBlockEnabled(nextState);
    await window.akbStudio.setAdBlockerEnabled(activeProfile.id, nextState);
  };

  return (
    <header className="akb-topbar-shell flex flex-col justify-between border-b border-slate-200 dark:border-studio-borderDark bg-studio-light dark:bg-studio-cardDark dark:bg-studio-dark/95 backdrop-blur-xl px-3 pt-2 pb-1 select-none app-drag z-30">
      {/* Top Row: Tabs Bar & Profiles Switcher */}
      <div className="flex items-center justify-between gap-3 h-8">
        {/* Left macOS Traffic Lights Spacing */}
        <div className="w-[72px] shrink-0" />

        {/* Studio Home Logo / Tab */}
        <button
          onClick={onHomeClick}
          className={`app-no-drag flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold transition-all shrink-0 ${
            activeTabId === null
              ? 'bg-studio-emerald text-white shadow-sm ring-1 ring-studio-emerald'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-studio-slateDark'
          }`}
        >
          <Home className="w-3.5 h-3.5" />
          <span>Studio Home</span>
        </button>

        {/* Browser Tabs Scrollable Bar */}
        <div className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar app-no-drag max-w-4xl">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => onSelectTab(tab.id)}
                className={`group relative flex items-center gap-2 px-3 py-1 text-xs rounded-xl cursor-pointer transition-all max-w-[200px] min-w-[120px] ${
                  isActive
                    ? 'bg-white dark:bg-studio-cardDark text-slate-900 dark:text-white shadow-sm ring-1 ring-slate-200 dark:ring-studio-borderDark'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-studio-slateDark/70'
                }`}
              >
                {tab.isLoading ? (
                  <Loader2 className="w-3.5 h-3.5 text-studio-emerald animate-spin shrink-0" />
                ) : tab.favicon ? (
                  <img src={tab.favicon} alt="" className="w-3.5 h-3.5 rounded-sm shrink-0" />
                ) : (
                  <div className="w-2 h-2 rounded-full bg-studio-emerald/70 shrink-0" />
                )}
                <span className="truncate flex-1 font-medium">{tab.title || 'Untitled'}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded-md hover:bg-slate-300 dark:hover:bg-studio-slateDark text-slate-400 hover:text-slate-700 dark:hover:text-white transition-opacity"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          <button
            onClick={() => onNewTab()}
            className="app-no-drag p-1 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-studio-slateDark transition-colors shrink-0"
            title="New Tab (Cmd+T)"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Action Icons: Split Screen, Theme, Lock, Profile Switcher */}
        <div className="flex items-center gap-2 shrink-0 app-no-drag">
          {/* Studio Capture: screenshots & screen recordings */}
          <button
            onClick={() => onOpenCapture?.()}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold transition-all shadow-sm text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-studio-slateDark hover:text-studio-emerald"
            title="Studio Capture — Screenshot or Record Screen (PNG/WebM → Downloads/AKB Studio Captures)"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Capture</span>
          </button>

          {/* Universal Video & Audio Downloader Button */}
          <button
            onClick={() => {
              if (activeTab?.url) {
                onOpenDownloader(activeTab.url);
              } else {
                onToggleDownloader();
              }
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold transition-all shadow-sm ${
              isCurrentlyDownloading
                ? 'bg-studio-emerald text-white animate-pulse ring-2 ring-studio-emerald/50'
                : isDownloaderOpen
                ? 'bg-studio-emerald/20 text-studio-emerald ring-1 ring-studio-emerald'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-studio-slateDark'
            }`}
            title="Universal Video & Audio Downloader (MP4 / MP3)"
          >
            {isCurrentlyDownloading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{activeDownload?.progress || 0}%</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>↓ Download</span>
              </>
            )}
          </button>

          <button
            onClick={onToggleSplitScreen}
            className={`p-1.5 rounded-xl text-xs transition-colors ${
              isSplitScreen
                ? 'bg-studio-emerald/20 text-studio-emerald ring-1 ring-studio-emerald'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-studio-slateDark'
            }`}
            title="Split-Screen Mode (Side-by-Side)"
          >
            <Columns className="w-4 h-4" />
          </button>

          <button
            onClick={onToggleTheme}
            className="p-1.5 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-studio-slateDark transition-colors"
            title={`Switch to ${theme === 'emerald' ? 'Daylight Studio' : 'Emerald Dark'}`}
          >
            {theme === 'emerald' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>

          {/* Multi-Theme Color Swatches */}
          <div className="hidden xl:flex items-center gap-1 px-1.5 py-1 rounded-xl bg-white/70 dark:bg-studio-slateDark/80 border border-slate-200 dark:border-studio-borderDark">
            {[
              { id: "emerald", label: "Emerald", dot: "#10b981" },
              { id: "cobalt", label: "Cobalt", dot: "#3b82f6" },
              { id: "amber", label: "Amber", dot: "#f59e0b" },
              { id: "crimson", label: "Crimson", dot: "#f43f5e" },
              { id: "violet", label: "Violet", dot: "#8b5cf6" },
              { id: "daylight", label: "Daylight", dot: "#0284c7" },
            ].map((sw) => (
              <button
                key={sw.id}
                onClick={() => onSelectTheme && onSelectTheme(sw.id as any)}
                title={`${sw.label} Theme`}
                className={`w-4 h-4 rounded-full transition-transform cursor-pointer ${theme === sw.id ? "ring-2 ring-white scale-110" : "opacity-75 hover:opacity-100"}`}
                style={{ backgroundColor: sw.dot }}
              />
            ))}
          </div>

          {/* Lock Studio OS Button */}
          <button
            onClick={onLockApp}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 dark:text-rose-400 font-semibold border border-rose-500/20 dark:border-rose-500/30 transition-all text-xs shadow-sm hover:scale-[1.02] active:scale-[0.98]"
            title="Lock Studio OS (Touch ID / PIN, Cmd+L)"
          >
            <Lock className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <span>Lock</span>
          </button>

          {/* Profile Switcher Trigger */}
          <button
            onClick={onOpenProfileSwitcher}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark hover:border-studio-emerald dark:hover:border-studio-emerald shadow-sm transition-all text-xs"
            title="Profile Switcher & Portrait Upload"
          >
            {activeProfile.avatarUrl || heroPortrait ? (
              <img
                src={activeProfile.avatarUrl || heroPortrait}
                alt={activeProfile.name}
                className="w-5 h-5 rounded-full object-cover ring-1 ring-studio-emerald"
              />
            ) : (
              <div
                className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                style={{ backgroundColor: activeProfile.color || '#10b981' }}
              >
                {activeProfile.name.substring(0, 1).toUpperCase()}
              </div>
            )}
            <span className="font-semibold text-slate-800 dark:text-slate-200 max-w-[100px] truncate">
              {activeProfile.name}
            </span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>
        </div>
      </div>

      {/* Row 2: Omnibox Address Bar & Shield Indicator */}
      <div className="flex items-center gap-2 h-9 px-1 mt-1">
        {/* Navigation Buttons */}
        <div className="flex items-center gap-1 app-no-drag">
          <button
            onClick={onBack}
            disabled={!activeTab?.canGoBack}
            className="p-1.5 rounded-xl text-slate-500 disabled:opacity-30 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-studio-slateDark transition-colors"
            title="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={onForward}
            disabled={!activeTab?.canGoForward}
            className="p-1.5 rounded-xl text-slate-500 disabled:opacity-30 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-studio-slateDark transition-colors"
            title="Forward"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={onReload}
            className="p-1.5 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-studio-slateDark transition-colors"
            title="Reload (Cmd+R)"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Omnibox Form */}
        <form
          onSubmit={handleAddressSubmit}
          className="flex-1 relative flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark focus-within:border-studio-emerald focus-within:ring-1 focus-within:ring-studio-emerald transition-all shadow-inner app-no-drag"
        >
          {/* Command Palette Trigger */}
          <button
            type="button"
            onClick={() => onOpenCommandPalette?.()}
            className="p-1 rounded-lg text-slate-400 hover:text-studio-emerald hover:bg-studio-light dark:bg-studio-cardDark dark:hover:bg-studio-slateDark transition-colors"
            title="Search Everything (Cmd+K / Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          {/* Shield Popover Trigger */}
          <div ref={shieldRef} className="relative">
            <button
              type="button"
              onClick={() => setIsShieldPopoverOpen((prev) => !prev)}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs font-semibold transition-all ${
                isAdBlockEnabled
                  ? 'text-studio-emerald hover:bg-studio-emerald/10'
                  : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-studio-slateDark'
              }`}
              title={`Ad & Tracker Shield: ${isAdBlockEnabled ? 'Enabled' : 'Disabled'} (${blockedAdsCount} blocked)`}
            >
              <Shield className={`w-3.5 h-3.5 ${isAdBlockEnabled ? 'text-studio-emerald fill-studio-emerald/20' : 'text-slate-400'}`} />
              {blockedAdsCount > 0 && (
                <span className="text-[10px] font-bold tracking-tight text-studio-emerald">
                  {blockedAdsCount}
                </span>
              )}
            </button>

            {/* Shield Settings Popover */}
            {isShieldPopoverOpen && (
              <div className="absolute left-0 top-full mt-2 w-64 rounded-2xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark shadow-2xl p-3 z-50 text-slate-800 dark:text-slate-100 animate-in fade-in slide-in-from-top-1">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-studio-borderDark/60">
                  <div className="flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-studio-emerald" />
                    <span className="font-bold text-xs">Ad & Tracker Shield</span>
                  </div>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      isAdBlockEnabled
                        ? 'bg-studio-emerald/10 text-studio-emerald border border-studio-emerald/20'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                    }`}
                  >
                    {isAdBlockEnabled ? 'PROTECTED' : 'PAUSED'}
                  </span>
                </div>

                <div className="py-2.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Blocked on Profile:</span>
                    <span className="font-mono font-bold text-studio-emerald text-sm">
                      {blockedAdsCount} ads & trackers
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Fast network-level filter blocking DoubleClick, trackers, YouTube ad beacons, popunders, and cosmetic overlays.
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-studio-borderDark/60 flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Shield Status
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleAdBlocker}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                      isAdBlockEnabled
                        ? 'bg-studio-emerald text-white shadow-sm hover:bg-emerald-600'
                        : 'bg-slate-200 dark:bg-studio-slateDark text-slate-600 dark:text-slate-300 hover:bg-slate-300'
                    }`}
                  >
                    {isAdBlockEnabled ? 'Turn Off' : 'Turn On'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            placeholder="Search Google or enter web address..."
            className="flex-1 text-xs bg-transparent text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
          />

          {/* Bookmark Star Button (1-Click Save/Remove) */}
          {activeTab && (
            <button
              type="button"
              onClick={handleToggleBookmark}
              className={`p-1 rounded-lg transition-colors ${
                isCurrentUrlBookmarked
                  ? 'text-amber-400 hover:text-amber-500'
                  : 'text-slate-400 hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-studio-slateDark'
              }`}
              title={isCurrentUrlBookmarked ? 'Remove Bookmark (★)' : 'Add Bookmark to Profile (☆)'}
            >
              <Star
                className={`w-3.5 h-3.5 ${
                  isCurrentUrlBookmarked ? 'fill-amber-400 text-amber-400' : ''
                }`}
              />
            </button>
          )}

          {/* 1-Click Chrome Session Sync button when on Google Login / Rejected */}
          {(activeTab?.isGoogleSignIn || addressInput.toLowerCase().includes('accounts.google.com') || addressInput.toLowerCase().includes('/signin/rejected')) && (
            <div className="flex items-center gap-1 shrink-0 px-1 py-0.5 rounded-lg bg-studio-emerald/10 border border-studio-emerald/30">
              <button
                type="button"
                onClick={handleSyncGoogleSession}
                disabled={isSyncingGoogle}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-studio-emerald text-white hover:bg-studio-emeraldHover font-semibold text-[11px] shadow-sm transition-all"
                title="Sync Google session cookies from Chrome directly into workspace"
              >
                <RotateCw className={`w-3 h-3 ${isSyncingGoogle ? 'animate-spin' : ''}`} />
                <span>{isSyncingGoogle ? 'Syncing...' : 'Sync from Chrome'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.akbStudio?.openInSystemChrome) {
                    window.akbStudio.openInSystemChrome('https://accounts.google.com/ServiceLogin?continue=https://mail.google.com');
                  }
                }}
                className="p-1 rounded-md text-slate-400 hover:text-studio-emerald hover:bg-white/20 dark:hover:bg-black/30 transition-colors"
                title="Open Google Login in System Chrome (Passkey / Phone Prompt Ready)"
              >
                <Globe className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Omnibox Download Button */}
          <button
            type="button"
            onClick={() => onOpenDownloader(activeTab?.url || addressInput)}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs font-medium transition-all ${
              isCurrentlyDownloading
                ? 'bg-studio-emerald text-white shadow-sm animate-pulse'
                : hasDownloadCandidate
                ? 'bg-studio-emerald text-white shadow-sm animate-pulse'
                : 'text-slate-400 hover:text-studio-emerald hover:bg-slate-100 dark:hover:bg-studio-slateDark'
            }`}
            title="Download Media with AKB Studio (yt-dlp + ffmpeg)"
          >
            {isCurrentlyDownloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {isCurrentlyDownloading ? `${activeDownload?.progress}%` : 'Download'}
            </span>
          </button>
        </form>
      </div>

      {/* Row 3: Bookmarks Bar (Favicon + Title + 1-Click Launch + Delete + Quick Import) */}
      {isBookmarksBarVisible && (
        <div className="flex items-center gap-2.5 h-9 px-3 py-1.5 mt-1 border-t border-emerald-900/40 overflow-x-auto no-scrollbar app-no-drag text-xs">
          {bookmarks.length > 0 ? (
            bookmarks.map((bm) => (
              <div
                key={bm.id}
                onClick={() => onNavigate(bm.url)}
                className="group relative flex items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-800/40 text-slate-200 cursor-pointer transition-all shrink-0 max-w-[200px] shadow-sm"
                title={`${bm.title}\n${bm.url}`}
              >
                {bm.favicon ? (
                  <img
                    src={bm.favicon}
                    alt=""
                    className="w-3.5 h-3.5 rounded-sm shrink-0"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
                <span className="truncate font-medium text-[11px] text-slate-200">{bm.title}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteBookmark(bm.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-emerald-800/60 rounded text-slate-400 hover:text-white transition-opacity ml-1"
                  title="Remove Bookmark"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            ))
          ) : (
            <span className="text-[11px] text-slate-400 pl-1">
              No bookmarks yet for {activeProfile.name}. Click ★ to bookmark any page.
            </span>
          )}

          {/* Quick Import Bookmarks Trigger */}
          <button
            onClick={() => {
              if (onOpenSettings) onOpenSettings();
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] text-emerald-400/80 hover:text-emerald-300 hover:bg-emerald-950/40 border border-transparent hover:border-emerald-800/30 transition-colors shrink-0 ml-auto"
            title="Import Bookmarks from Chrome, Brave or Edge"
          >
            <FolderPlus className="w-3 h-3 text-emerald-400" />
            <span>Import Bookmarks</span>
          </button>
        </div>
      )}
      {/* Studio Tools Horizontal Bar */}
      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-studio-light dark:bg-studio-cardDark dark:bg-[#0b1318] border-b border-slate-200 dark:border-studio-borderDark overflow-x-auto no-scrollbar shrink-0">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mr-1 shrink-0">Studio Tools</span>
        {[
          { id: "pdf-suite", label: "PDF Suite", icon: FileText, onClick: onOpenPdfSuite },
          { id: "studio-sheets", label: "Studio Sheets", icon: FileSpreadsheet, onClick: onOpenStudioSheets },
          { id: "studio-invoices", label: "Studio Invoices", icon: ReceiptText, onClick: onOpenStudioInvoices },
          { id: "opensource-hub", label: "Open-Source Hub", icon: Boxes, onClick: onOpenOpenSourceHub },
          { id: "dictation", label: "Voice Dictation", icon: Mic, onClick: onOpenDictation },
          { id: "media-studio", label: "Media Studio", icon: Film, onClick: onOpenMediaStudio },
          { id: "photopea", label: "Photo Studio", icon: ImageIcon, onClick: onOpenPhotoStudio },
          { id: "artcraft-studio", label: "ArtCraft Studio", icon: Palette, onClick: onOpenArtCraftStudio },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeAppId === item.id;
          return (
            <button
              key={item.id}
              onClick={item.onClick}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all shrink-0 cursor-pointer ${
                active
                  ? "bg-studio-emerald text-white shadow-sm"
                  : "bg-white/80 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-studio-borderDark"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          <button
            onClick={onLockApp}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 dark:text-rose-400 border border-rose-500/30 text-[11px] font-semibold transition-all cursor-pointer"
            title="Lock Studio OS (Touch ID / PIN, Cmd+L)"
          >
            <Lock className="w-3 h-3 shrink-0" />
            <span>Lock Studio</span>
          </button>
          {onOpenSettings && (
            <button
              onClick={onOpenSettings}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-studio-borderDark text-[11px] font-semibold transition-all cursor-pointer"
              title="Studio Settings"
            >
              <Settings className="w-3 h-3 shrink-0" />
              <span>Settings</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
