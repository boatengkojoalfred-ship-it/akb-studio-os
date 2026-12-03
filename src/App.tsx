import React, { useState, useEffect } from 'react';
import {
  Home,
  FileText,
  FileSpreadsheet,
  Boxes,
  Mic,
  ReceiptText,
  Film,
  Camera,
  User,
  MessageCircle,
  Globe,
  Bookmark,
} from 'lucide-react';
import { TopBar } from './components/TopBar';
import { LeftRail } from './components/LeftRail';
import { StudioDashboard } from './pages/StudioDashboard';
import { OfflinePdfSuite } from './pages/OfflinePdfSuite';
import { OpenSourceHub } from './pages/OpenSourceHub';
import { DictationScratchpad } from './pages/DictationScratchpad';
import { StudioSheets } from './pages/StudioSheets';
import { StudioInvoices } from './pages/StudioInvoices';
import { MediaStudio } from './pages/MediaStudio';
import { CaptureModal } from './components/CaptureModal';
import { CommandPalette, CommandItem } from './components/CommandPalette';
import { ProfileSwitcher } from './components/ProfileSwitcher';
import { AvatarUploadModal } from './components/AvatarUploadModal';
import { VideoDownloaderModal } from './components/VideoDownloaderModal';
import { LockScreen } from './components/LockScreen';
import { SettingsModal } from './components/SettingsModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Profile, TabInfo, AppSettings, SocialAccount, SocialPlatformId, DownloadProgress } from './types';

export const App: React.FC = () => {
  // Profiles State
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfile, setActiveProfile] = useState<Profile>({
    id: 'boatengkojoalfred',
    name: 'Boatengkojoalfred',
    email: 'boatengkojoalfred@gmail.com',
    avatarUrl: '',
    createdAt: Date.now(),
  });

  // Social Multi-Accounts State
  const [socialAccounts, setSocialAccounts] = useState<SocialAccount[]>([]);
  const [activeSocialAccountId, setActiveSocialAccountId] = useState<string | null>(null);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [chatPopups, setChatPopups] = useState<Array<{ id: string; accountId: string | null; accountName: string; sender: string; text: string; timestamp: number }>>([]);

  // Navigation & View State
  const [activeAppView, setActiveAppView] = useState<
    | 'dashboard'
    | 'pdf-suite'
    | 'opensource-hub'
    | 'dictation'
    | 'studio-sheets'
    | 'studio-invoices'
    | 'media-studio'
    | 'browser'
    | 'social'
  >('dashboard');
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [isSplitScreen, setIsSplitScreen] = useState(false);

  // Appearance & Assets
  const [theme, setTheme] = useState<'emerald' | 'cobalt' | 'amber' | 'crimson' | 'violet' | 'daylight'>('cobalt');
  const [heroPortrait, setHeroPortrait] = useState<string>('');
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined') {
        if (window.akbStudio?.isE2ESkipLock === true) {
          return false;
        }
        if (window.akbStudioEnv?.AKB_E2E_SKIP_LOCK === '1') {
          return false;
        }
      }
      if (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_AKB_E2E_SKIP_LOCK === '1') {
        return false;
      }
      if (typeof process !== 'undefined' && process?.env?.AKB_E2E_SKIP_LOCK === '1') {
        return false;
      }
    } catch {
      // safe fallback
    }
    return true;
  });

  // Video Downloader State
  const [isDownloaderOpen, setIsDownloaderOpen] = useState(false);
  const [downloaderUrl, setDownloaderUrl] = useState('');
  const [activeDownload, setActiveDownload] = useState<DownloadProgress | null>(null);

  // Settings
  const [settings, setSettings] = useState<AppSettings>({
    theme: 'emerald',
    activeProfileId: 'boatengkojoalfred',
    heroPortraitPath: '',
    pinCode: '1234',
    touchIdEnabled: true,
    autoLockMinutes: 0,
    openSourceEndpoints: {
      postiz: 'http://localhost:3000',
      openwhispr: 'http://localhost:8000',
      appflowy: 'http://localhost:8080',
      nocodb: 'http://localhost:8082',
      voicestudio: 'http://localhost:7860',
      openGenerativeAi: 'http://localhost:5000',
      seedvr2: 'http://localhost:7865',
    },
    bookmarks: [],
    scratchpad: '',
    promptVault: [],
  });

  // Modals
  const [isProfileSwitcherOpen, setIsProfileSwitcherOpen] = useState(false);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [avatarTargetId, setAvatarTargetId] = useState('hero-portrait');
  const [avatarTargetName, setAvatarTargetName] = useState('Home Dashboard');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAddAccountModalOpen, setIsAddAccountModalOpen] = useState(false);
  const [initialPlatformForAdd, setInitialPlatformForAdd] = useState<SocialPlatformId | undefined>(undefined);
  const [isCaptureOpen, setIsCaptureOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // Initial Load & IPC setup
  useEffect(() => {
    async function init() {
      if (!window.akbStudio) return;

      const [loadedProfiles, loadedSettings, loadedHero, loadedSocial] = await Promise.all([
        window.akbStudio.getProfiles(),
        window.akbStudio.getSettings(),
        window.akbStudio.getHeroPortrait(),
        window.akbStudio.getSocialAccounts ? window.akbStudio.getSocialAccounts() : Promise.resolve([]),
      ]);

      setProfiles(loadedProfiles);
      setSettings(loadedSettings);
      setHeroPortrait(loadedHero);
      setTheme(loadedSettings.theme || 'emerald');
      if (loadedSocial && loadedSocial.length > 0) {
        setSocialAccounts(loadedSocial);
      }

      // Match active profile
      const found = loadedProfiles.find((p) => p.id === loadedSettings.activeProfileId);
      if (found) {
        setActiveProfile(found);
      } else if (loadedProfiles.length > 0) {
        setActiveProfile(loadedProfiles[0]);
      }
    }

    init();

    // Event listeners
    if (window.akbStudio) {
      const unsubTab = window.akbStudio.onTabUpdated((updatedTab) => {
        setTabs((prev) => {
          const idx = prev.findIndex((t) => t.id === updatedTab.id);
          if (idx !== -1) {
            const curr = prev[idx];
            if (
              curr.title === updatedTab.title &&
              curr.url === updatedTab.url &&
              curr.isLoading === updatedTab.isLoading &&
              curr.canGoBack === updatedTab.canGoBack &&
              curr.canGoForward === updatedTab.canGoForward &&
              curr.favicon === updatedTab.favicon
            ) {
              return prev;
            }
            const next = [...prev];
            next[idx] = updatedTab;
            return next;
          }
          return [...prev, updatedTab];
        });
      });

      const unsubActive = window.akbStudio.onActiveTabChanged((tabId) => {
        if (!tabId && activeAppView === 'browser') {
          setActiveTabId(null);
          setActiveAppView('dashboard');
        }
      });

      const unsubSocialUnread = window.akbStudio.onSocialUnreadUpdated
        ? window.akbStudio.onSocialUnreadUpdated((data) => {
            setSocialAccounts((prev) =>
              prev.map((acc) =>
                acc.id === data.accountId ? { ...acc, unreadCount: data.unreadCount } : acc
              )
            );
          })
        : () => {};

      const unsubActiveSocial = window.akbStudio.onActiveSocialAccountChanged
        ? window.akbStudio.onActiveSocialAccountChanged((accountId) => {
            setActiveSocialAccountId(accountId);
            if (accountId) {
              setActiveAppView('social');
              setActiveTabId(null);
            }
          })
        : () => {};

      const unsubFocusAccount = window.akbStudio.onFocusAccount
        ? window.akbStudio.onFocusAccount((data) => {
            if (data?.accountId) {
              const rawId = String(data.accountId).trim();
              const normalized = rawId.replace(/^(?:persist:)?social[-_]/, '');
              setSocialAccounts((currentAccounts) => {
                const matched = currentAccounts.find(
                  (a) => a.id === rawId || a.id.replace(/^(?:persist:)?social[-_]/, '').trim() === normalized
                );
                const resolvedId = matched ? matched.id : rawId;
                setActiveSocialAccountId((prevActiveId) => {
                  console.log('[NotifyClick] renderer focus-account', {
                    accountId: resolvedId,
                    activeSocialAccountId: prevActiveId,
                  });
                  return resolvedId;
                });
                setActiveTabId(null);
                setActiveAppView('social');
                if (typeof window.akbStudio.activateSocialAccount === 'function') {
                  void window.akbStudio.activateSocialAccount(resolvedId);
                }
                return currentAccounts;
              });
            }
          })
        : () => {};

      const unsubChatPopup = window.akbStudio.onChatNotificationPopup
        ? window.akbStudio.onChatNotificationPopup((data) => {
            const id = `${data.timestamp}-${Math.random().toString(36).slice(2, 8)}`;
            const popup = {
              id,
              accountId: data.accountId || null,
              accountName: data.accountName,
              sender: data.sender || data.title || data.accountName,
              text: data.text || data.body || 'New message',
              timestamp: data.timestamp || Date.now(),
            };
            setChatPopups((prev) => [popup, ...prev].slice(0, 4));
            try {
              const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
              if (AudioCtx) {
                const ctx = new AudioCtx();
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.value = 880;
                gain.gain.value = 0.02;
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start();
                osc.stop(ctx.currentTime + 0.08);
                osc.onended = () => { void ctx.close(); };
              }
            } catch {}
            setTimeout(() => {
              setChatPopups((prev) => prev.filter((item) => item.id !== id));
            }, 6000);
          })
        : () => {};

      const unsubNewTab = window.akbStudio.onOpenNewTabRequested(({ url, profileId }) => {
        handleCreateNewTab(url, profileId);
      });

      const unsubDownloadProgress = window.akbStudio.onDownloadProgress((item) => {
        if (item.status === 'downloading' || item.status === 'converting' || item.status === 'queued') {
          setActiveDownload(item);
        } else if (item.status === 'completed' || item.status === 'error') {
          setActiveDownload(item);
          setTimeout(() => {
            setActiveDownload((current) => (current?.id === item.id ? null : current));
          }, 4000);
        }
      });

      const unsubTriggerDownload = window.akbStudio.onTriggerDownload(({ url }) => {
        setDownloaderUrl(url);
        setIsDownloaderOpen(true);
      });

      const unsubLock = window.akbStudio.onLockTriggered(() => {
        setIsLocked(true);
        setActiveAppView('dashboard');
        if (window.akbStudio) {
          window.akbStudio.setLocked(true);
          window.akbStudio.showHomeDashboard();
        }
      });

      const unsubTheme = window.akbStudio.onToggleTheme(() => {
        handleToggleTheme();
      });

      const unsubSettingsReq = window.akbStudio.onOpenSettingsRequested
        ? window.akbStudio.onOpenSettingsRequested(() => {
            setIsSettingsOpen(true);
          })
        : () => {};

      const unsubDictationReq = window.akbStudio.onOpenDictationRequested
        ? window.akbStudio.onOpenDictationRequested(() => {
            handleOpenDictation();
          })
        : () => {};

      return () => {
        unsubTab();
        unsubActive();
        unsubSocialUnread();
        unsubActiveSocial();
        unsubFocusAccount();
        unsubChatPopup();
        unsubNewTab();
        unsubDownloadProgress();
        unsubTriggerDownload();
        unsubLock();
        unsubTheme();
        unsubSettingsReq();
        unsubDictationReq();
      };
    }
  }, [activeAppView]);

  // Non-blocking download drawer does NOT count as a modal overlay that detaches views!
  const isAnyModalOpen =
    isProfileSwitcherOpen ||
    isAvatarModalOpen ||
    isSettingsOpen ||
    isLocked ||
    isAddAccountModalOpen ||
    isCaptureOpen ||
    isCommandPaletteOpen;
  const isInternalView = activeAppView !== 'browser' && activeAppView !== 'social';

  // Synchronize lock state with Electron ViewsManager
  useEffect(() => {
    if (window.akbStudio && typeof window.akbStudio.setLocked === 'function') {
      window.akbStudio.setLocked(isLocked);
    }
  }, [isLocked]);

  useEffect(() => {
    if (!window.akbStudio) return;
    if (typeof window.akbStudio.setScrcpyVisible === 'function') {
      void window.akbStudio.setScrcpyVisible(!isAnyModalOpen && activeAppView === 'opensource-hub');
    }
    if (isAnyModalOpen || isInternalView) {
      window.akbStudio.detachViews();
      window.akbStudio.setOverlayActive(true);
    } else if (activeAppView === 'browser' && activeTabId) {
      window.akbStudio.setOverlayActive(false);
      window.akbStudio.activateTab(activeTabId);
    } else if (activeAppView === 'social' && activeSocialAccountId) {
      window.akbStudio.setOverlayActive(false);
      window.akbStudio.activateSocialAccount(activeSocialAccountId);
    }
  }, [isAnyModalOpen, isInternalView, activeAppView, activeTabId, activeSocialAccountId]);

  // Update theme attribute & dark class on HTML element
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    if (theme === "daylight") {
      document.documentElement.classList.remove("dark");
    } else {
      document.documentElement.classList.add("dark");
    }
  }, [theme]);

  // Universal command palette shortcut (Cmd+K on macOS, Ctrl+K elsewhere)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const STUDIO_THEMES: Array<"emerald" | "cobalt" | "amber" | "crimson" | "violet" | "daylight"> = [
    "emerald",
    "cobalt",
    "amber",
    "crimson",
    "violet",
    "daylight",
  ];
  const handleSelectTheme = async (nextTheme: "emerald" | "cobalt" | "amber" | "crimson" | "violet" | "daylight") => {
    setTheme(nextTheme);
    if (window.akbStudio) {
      await window.akbStudio.saveSettings({ theme: nextTheme });
    }
  };
  const handleToggleTheme = async () => {
    const idx = STUDIO_THEMES.indexOf(theme);
    const nextTheme = STUDIO_THEMES[(idx + 1) % STUDIO_THEMES.length] || "cobalt";
    await handleSelectTheme(nextTheme);
  };

  // Browser Tab actions
  const handleCreateNewTab = async (url: string = 'https://www.google.com', profileId?: string) => {
    if (!window.akbStudio) return;
    const pId = profileId || activeProfile.id;
    setActiveSocialAccountId(null);
    setActiveAppView('browser');
    const newTab = await window.akbStudio.createTab(pId, url);
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === newTab.id);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = newTab;
        return next;
      }
      return [...prev, newTab];
    });
    setActiveTabId(newTab.id);
  };

  const handleSelectTab = async (tabId: string) => {
    setActiveSocialAccountId(null);
    setActiveTabId(tabId);
    setActiveAppView('browser');
    if (window.akbStudio) {
      await window.akbStudio.activateTab(tabId);
    }
  };

  const handleCloseTab = async (tabId: string) => {
    if (!window.akbStudio) return;
    await window.akbStudio.closeTab(tabId);
    const remaining = tabs.filter((t) => t.id !== tabId);
    setTabs(remaining);

    if (activeTabId === tabId) {
      if (remaining.length > 0) {
        handleSelectTab(remaining[remaining.length - 1].id);
      } else {
        handleHomeClick();
      }
    }
  };

  const handleHomeClick = () => {
    setActiveTabId(null);
    setActiveSocialAccountId(null);
    setActiveAppView('dashboard');
    if (window.akbStudio) {
      window.akbStudio.showHomeDashboard();
    }
  };

  const handleNavigate = (url: string) => {
    if (activeAppView === 'browser' && activeTabId && window.akbStudio) {
      window.akbStudio.navigateTab(activeTabId, url);
    } else {
      handleCreateNewTab(url);
    }
  };

  const handleBack = () => {
    if (activeTabId && window.akbStudio) {
      window.akbStudio.goBack(activeTabId);
    }
  };

  const handleForward = () => {
    if (activeTabId && window.akbStudio) {
      window.akbStudio.goForward(activeTabId);
    }
  };

  const handleReload = () => {
    if (activeTabId && window.akbStudio) {
      window.akbStudio.reload(activeTabId);
    }
  };

  const handleToggleSplitScreen = async () => {
    if (!window.akbStudio) return;
    const nextState = !isSplitScreen;
    setIsSplitScreen(nextState);

    if (nextState) {
      const otherTab = tabs.find((t) => t.id !== activeTabId);
      if (otherTab) {
        await window.akbStudio.setSplitScreen(true, otherTab.id);
      } else {
        const newTab = await window.akbStudio.createTab(activeProfile.id, 'https://www.google.com');
        setTabs((prev) => [...prev, newTab]);
        await window.akbStudio.setSplitScreen(true, newTab.id);
      }
    } else {
      await window.akbStudio.setSplitScreen(false);
    }
  };

  // Social Multi-Accounts Actions
  const handleSelectSocialAccount = async (accountId: string) => {
    setActiveTabId(null);
    setActiveSocialAccountId(accountId);
    setActiveAppView('social');
    if (window.akbStudio && typeof window.akbStudio.activateSocialAccount === 'function') {
      await window.akbStudio.activateSocialAccount(accountId);
    }
  };

  const handleAddSocialAccount = async (
    platformId: SocialPlatformId,
    name: string,
    customUrl?: string
  ) => {
    if (!window.akbStudio || typeof window.akbStudio.addSocialAccount !== 'function') return;
    const created = await window.akbStudio.addSocialAccount(platformId, name, customUrl);
    setSocialAccounts((prev) => [...prev, created]);
    handleSelectSocialAccount(created.id);
  };

  const handleDeleteSocialAccount = async (accountId: string) => {
    if (!window.akbStudio || typeof window.akbStudio.deleteSocialAccount !== 'function') return;
    const ok = await window.akbStudio.deleteSocialAccount(accountId);
    if (ok) {
      setSocialAccounts((prev) => prev.filter((a) => a.id !== accountId));
      if (activeSocialAccountId === accountId) {
        handleHomeClick();
      }
    }
  };

  const handleUpdateSocialAccount = async (
    id: string,
    updates: Partial<SocialAccount>
  ) => {
    if (!window.akbStudio || typeof window.akbStudio.updateSocialAccount !== 'function') return;
    const updated = await window.akbStudio.updateSocialAccount(id, updates);
    if (updated) {
      setSocialAccounts((prev) =>
        prev.map((acc) => (acc.id === id ? { ...acc, ...updates } : acc))
      );
    }
  };

  const handleOpenAddAccountModal = (platformId?: SocialPlatformId) => {
    setInitialPlatformForAdd(platformId);
    setIsAddAccountModalOpen(true);
  };

  const handleToggleSidebar = () => {
    const next = !isSidebarExpanded;
    setIsSidebarExpanded(next);
    if (window.akbStudio && typeof window.akbStudio.updateViewBounds === 'function') {
      window.akbStudio.updateViewBounds({ x: next ? 260 : 68 });
    }
  };

  // Profile actions
  const handleSelectProfile = async (profile: Profile) => {
    setActiveProfile(profile);
    if (window.akbStudio) {
      await window.akbStudio.saveSettings({ activeProfileId: profile.id });
    }
  };

  const handleAddProfile = async (name: string, email: string, color?: string) => {
    if (!window.akbStudio) return;
    const created = await window.akbStudio.addProfile(name, email, color);
    setProfiles((prev) => [...prev, created]);
    handleSelectProfile(created);
  };

  const handleDeleteProfile = async (id: string) => {
    if (!window.akbStudio) return;
    const ok = await window.akbStudio.deleteProfile(id);
    if (ok) {
      const remaining = profiles.filter((p) => p.id !== id);
      setProfiles(remaining);
      if (activeProfile.id === id && remaining.length > 0) {
        handleSelectProfile(remaining[0]);
      }
    }
  };

  const handleUpdateProfile = async (id: string, updates: Partial<Profile>) => {
    if (!window.akbStudio) return;
    const updated = await window.akbStudio.updateProfile(id, updates);
    if (updated) {
      setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)));
      if (activeProfile.id === id) {
        setActiveProfile((prev) => ({ ...prev, ...updates }));
      }
    }
  };

  const handleSignInGmail = async (profile: Profile) => {
    await handleSelectProfile(profile);
    await handleUpdateProfile(profile.id, { isSignedIn: true });
    await handleCreateNewTab('https://mail.google.com', profile.id);
    setIsProfileSwitcherOpen(false);
  };

  const handleOpenApp = async (appId: string, url?: string, title?: string) => {
    const launched = await window.akbStudio?.launchStudioTool?.({ id: appId, url, title });
    if (launched?.success && launched.action === 'tab' && launched.url) {
      const launchedUrl = launched.url;
      const existingTab = tabs.find(
        (t) => t.profileId === activeProfile.id && (t.url === launchedUrl || t.url.startsWith(launchedUrl))
      );
      if (existingTab) {
        await handleSelectTab(existingTab.id);
      }
      return;
    }
    if (launched || !url) return;
    const existingTab = tabs.find(
      (t) => t.profileId === activeProfile.id && (t.url === url || t.url.startsWith(url))
    );
    if (existingTab) {
      await handleSelectTab(existingTab.id);
    } else {
      await handleCreateNewTab(url);
    }
  };

  // Open native sub-pages
  const handleOpenPdfSuite = () => {
    setActiveAppView('pdf-suite');
    setActiveTabId(null);
    setActiveSocialAccountId(null);
    if (window.akbStudio) window.akbStudio.showHomeDashboard();
  };

  const handleOpenOpenSourceHub = () => {
    setActiveAppView('opensource-hub');
    setActiveTabId(null);
    setActiveSocialAccountId(null);
    if (window.akbStudio) window.akbStudio.showHomeDashboard();
  };

  const handleOpenDictation = () => {
    setActiveAppView('dictation');
    setActiveTabId(null);
    setActiveSocialAccountId(null);
    if (window.akbStudio) window.akbStudio.showHomeDashboard();
  };

  const handleOpenStudioSheets = () => {
    setActiveAppView('studio-sheets');
    setActiveTabId(null);
    setActiveSocialAccountId(null);
    if (window.akbStudio) window.akbStudio.showHomeDashboard();
  };

  const handleOpenStudioInvoices = () => {
    setActiveAppView('studio-invoices');
    setActiveTabId(null);
    setActiveSocialAccountId(null);
    if (window.akbStudio) window.akbStudio.showHomeDashboard();
  };

  const handleOpenMediaStudio = () => {
    setActiveAppView('media-studio');
    setActiveTabId(null);
    setActiveSocialAccountId(null);
    if (window.akbStudio) window.akbStudio.showHomeDashboard();
  };

  const handleOpenAvatarModal = (targetId: string = 'hero-portrait') => {
    setAvatarTargetId(targetId);
    setAvatarTargetName(targetId === 'hero-portrait' ? 'Home Dashboard' : 'Profile');
    setIsAvatarModalOpen(true);
  };

  const handleAvatarSaved = async (dataUrl: string, targetId: string = avatarTargetId) => {
    if (targetId === 'hero-portrait') {
      setHeroPortrait(dataUrl);
    } else {
      setProfiles((prev) =>
        prev.map((p) => (p.id === targetId ? { ...p, avatarUrl: dataUrl } : p))
      );
      if (activeProfile.id === targetId) {
        setActiveProfile((prev) => ({ ...prev, avatarUrl: dataUrl }));
      }
    }
  };

  const handlePickAvatar = async (targetId: string = 'hero-portrait') => {
    try {
      if (window.akbStudio && typeof window.akbStudio.pickAvatarDialog === 'function') {
        const dataUrl = await window.akbStudio.pickAvatarDialog(targetId);
        if (dataUrl) {
          await handleAvatarSaved(dataUrl, targetId);
          return;
        }
        return;
      }
    } catch (err) {
      console.warn('Native avatar dialog failed, falling back to modal:', err);
    }
    handleOpenAvatarModal(targetId);
  };

  const handleSaveScratchpad = async (content: string) => {
    setSettings((prev) => ({ ...prev, scratchpad: content }));
    if (window.akbStudio) {
      await window.akbStudio.saveSettings({ scratchpad: content });
    }
  };

  const webTools: Array<{ id: string; name: string; url: string; keywords: string }> = [
    { id: 'photopea', name: 'Photopea', url: 'https://www.photopea.com', keywords: 'design photo editor' },
    { id: 'excalidraw', name: 'Excalidraw', url: 'https://excalidraw.com', keywords: 'whiteboard sketch wireframe' },
    { id: 'ashna-ai', name: 'Ashna AI', url: 'https://app.ashna.ai', keywords: 'ai creative' },
    { id: 'autoclip', name: 'AutoClip', url: 'https://github.com/zhouxiaoka/autoclip', keywords: 'video clips github' },
    { id: 'open-seo', name: 'OpenSEO', url: 'https://github.com/every-app/open-seo', keywords: 'seo github' },
    { id: 'httpsms', name: 'httpSMS', url: 'https://docs.httpsms.com', keywords: 'sms gateway docs' },
    { id: 'opencut', name: 'OpenCut', url: 'https://opencut.app', keywords: 'video editor' },
    { id: 'affine', name: 'AFFiNE', url: 'https://app.affine.pro', keywords: 'docs whiteboard kanban' },
    { id: 'signudoc', name: 'SignuDoc', url: 'https://github.com/NYLLON-SOFTWARE/SignuDoc', keywords: 'pdf signing' },
    { id: 'postiz', name: 'Postiz (local)', url: settings.openSourceEndpoints.postiz || 'http://localhost:3000', keywords: 'social scheduler' },
    { id: 'openwhispr', name: 'OpenWhispr (local)', url: settings.openSourceEndpoints.openwhispr || 'http://localhost:8000', keywords: 'dictation voice' },
    { id: 'appflowy', name: 'AppFlowy (local)', url: settings.openSourceEndpoints.appflowy || 'http://localhost:8080', keywords: 'docs wiki' },
    { id: 'nocodb', name: 'NocoDB (local)', url: settings.openSourceEndpoints.nocodb || 'http://localhost:8082', keywords: 'database crm' },
    { id: 'seedvr2', name: 'SeedVR2 (local)', url: settings.openSourceEndpoints.seedvr2 || 'http://localhost:7865', keywords: 'upscaler video' },
  ];

  const commandItems: CommandItem[] = [
    { id: 'nav-dashboard', label: 'Studio Dashboard', subtitle: 'Home overview', category: 'Pages', icon: Home, keywords: 'home start', action: handleHomeClick },
    { id: 'nav-pdf', label: 'Offline PDF Suite', subtitle: 'Merge, split, compress, JPG to PDF', category: 'Pages', icon: FileText, keywords: 'pdf', action: handleOpenPdfSuite },
    { id: 'nav-sheets', label: 'Studio Sheets', subtitle: 'Local spreadsheet', category: 'Pages', icon: FileSpreadsheet, keywords: 'spreadsheet csv', action: handleOpenStudioSheets },
    { id: 'nav-invoices', label: 'Studio Invoices', subtitle: 'Quotes & invoices in GHC or USD', category: 'Pages', icon: ReceiptText, keywords: 'billing clients quote invoice', action: handleOpenStudioInvoices },
    { id: 'nav-media', label: 'Media Studio', subtitle: 'Trim, compress, Reels crop, MP3', category: 'Pages', icon: Film, keywords: 'ffmpeg video audio', action: handleOpenMediaStudio },
    { id: 'nav-dictation', label: 'Voice Dictation', subtitle: 'Speech-to-text scratchpad', category: 'Pages', icon: Mic, keywords: 'voice speech', action: handleOpenDictation },
    { id: 'nav-hub', label: 'Open-Source Hub', subtitle: 'Curated and self-hosted tools', category: 'Pages', icon: Boxes, keywords: 'tools apps', action: handleOpenOpenSourceHub },
    { id: 'nav-capture', label: 'Studio Capture', subtitle: 'Screenshot or record your screen', category: 'Pages', icon: Camera, keywords: 'screen png webm', action: () => setIsCaptureOpen(true) },
    ...socialAccounts.map((account) => ({
      id: `social-${account.id}`,
      label: account.name,
      subtitle: `${account.platformId} account${account.url ? ` · ${account.url}` : ''}`,
      category: 'Social Accounts',
      icon: MessageCircle,
      keywords: account.platformId,
      action: () => handleSelectSocialAccount(account.id),
    })),
    ...profiles.map((profile) => ({
      id: `profile-${profile.id}`,
      label: profile.name,
      subtitle: profile.email,
      category: 'Profiles',
      icon: User,
      keywords: `profile ${profile.email}`,
      action: () => handleSelectProfile(profile),
    })),
    ...tabs.map((tab) => ({
      id: `tab-${tab.id}`,
      label: tab.title || 'Untitled tab',
      subtitle: tab.url,
      category: 'Open Tabs',
      icon: Globe,
      keywords: tab.url,
      action: () => handleSelectTab(tab.id),
    })),
    ...settings.bookmarks.map((bookmark) => ({
      id: `bookmark-${bookmark.id}`,
      label: bookmark.title,
      subtitle: bookmark.url,
      category: 'Bookmarks',
      icon: Bookmark,
      keywords: bookmark.url,
      action: () => handleNavigate(bookmark.url),
    })),
    ...webTools.map((tool) => ({
      id: `tool-${tool.id}`,
      label: tool.name,
      subtitle: tool.url,
      category: 'Tools & Web',
      icon: Globe,
      keywords: tool.keywords,
      action: () => handleOpenApp(tool.id, tool.url, tool.name),
    })),
  ];

  return (
    <div className="akb-app-shell flex flex-col h-screen w-screen overflow-hidden text-slate-800 dark:text-slate-100 antialiased font-sans">
      {/* Top Bar: Chromium Omnibox, Tabs, Profile Switcher, Themes & Non-blocking Download Trigger */}
      <TopBar
        tabs={tabs}
        activeTabId={activeAppView === 'browser' ? activeTabId : null}
        activeProfile={activeProfile}
        heroPortrait={heroPortrait}
        theme={theme}
        isSplitScreen={isSplitScreen}
        activeDownload={activeDownload}
        isDownloaderOpen={isDownloaderOpen}
        onSelectTab={handleSelectTab}
        onCloseTab={handleCloseTab}
        onNewTab={() => handleCreateNewTab()}
        onHomeClick={handleHomeClick}
        onBack={handleBack}
        onForward={handleForward}
        onReload={handleReload}
        onNavigate={handleNavigate}
        onToggleSplitScreen={handleToggleSplitScreen}
        onToggleTheme={handleToggleTheme}
        onSelectTheme={handleSelectTheme}
        onOpenProfileSwitcher={() => setIsProfileSwitcherOpen(true)}
        onOpenDownloader={(url) => {
          if (url) setDownloaderUrl(url);
          setIsDownloaderOpen(true);
        }}
        onToggleDownloader={() => {
          setIsDownloaderOpen((prev) => {
            const next = !prev;
            if (next) {
              const currentTab = tabs.find((t) => t.id === activeTabId);
              if (currentTab?.url) setDownloaderUrl(currentTab.url);
            }
            return next;
          });
        }}
        onLockApp={() => {
          setIsLocked(true);
          handleHomeClick();
        }}
        activeAppId={activeAppView}
        onOpenPdfSuite={handleOpenPdfSuite}
        onOpenStudioSheets={handleOpenStudioSheets}
        onOpenStudioInvoices={handleOpenStudioInvoices}
        onOpenOpenSourceHub={handleOpenOpenSourceHub}
        onOpenDictation={handleOpenDictation}
        onOpenMediaStudio={handleOpenMediaStudio}
        onOpenPhotoStudio={() => handleOpenApp("photopea", "https://www.photopea.com", "Photopea")}
        onOpenArtCraftStudio={() => handleOpenApp("artcraft-studio", "https://app.getartcraft.com", "ArtCraft Studio")}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenCapture={() => setIsCaptureOpen(true)}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onShieldPopoverChange={(isOpen) => {
          if (window.akbStudio && typeof window.akbStudio.setShieldOpen === 'function') {
            window.akbStudio.setShieldOpen(isOpen);
          }
        }}
      />

      {/* Main Body: Left Rail + Center Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Expandable Accounts & Platforms Sidebar */}
        <LeftRail
          socialAccounts={socialAccounts}
          activeSocialAccountId={activeAppView === 'social' ? activeSocialAccountId : null}
          activeAppId={
            activeAppView === 'pdf-suite'
              ? 'pdf-suite'
              : activeAppView === 'studio-sheets'
              ? 'studio-sheets'
              : activeAppView === 'studio-invoices'
              ? 'studio-invoices'
              : activeAppView === 'media-studio'
              ? 'media-studio'
              : activeAppView === 'opensource-hub'
              ? 'opensource-hub'
              : activeAppView === 'dictation'
              ? 'dictation'
              : null
          }
          isExpanded={isSidebarExpanded}
          isAddModalOpenProp={isAddAccountModalOpen}
          initialPlatformForAdd={initialPlatformForAdd}
          onCloseAddModalProp={() => setIsAddAccountModalOpen(false)}
          onToggleExpand={handleToggleSidebar}
          onSelectSocialAccount={handleSelectSocialAccount}
          onAddSocialAccount={handleAddSocialAccount}
          onUpdateSocialAccount={handleUpdateSocialAccount}
          onDeleteSocialAccount={handleDeleteSocialAccount}
          onModalOpenChange={(isOpen) => setIsAddAccountModalOpen(isOpen)}
          onOpenPdfSuite={handleOpenPdfSuite}
          onOpenStudioSheets={handleOpenStudioSheets}
          onOpenStudioInvoices={handleOpenStudioInvoices}
          onOpenOpenSourceHub={handleOpenOpenSourceHub}
          onOpenDictation={handleOpenDictation}
          onOpenMediaStudio={handleOpenMediaStudio}
          onOpenPhotoStudio={() => handleOpenApp('photopea', 'https://www.photopea.com', 'Photopea')}
          onOpenArtCraftStudio={() => handleOpenApp('artcraft-studio', 'https://app.getartcraft.com', 'ArtCraft Studio')}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onLockApp={() => {
            setIsLocked(true);
            handleHomeClick();
          }}
        />

        {/* Center Content Area */}
        <main className="flex-1 h-full overflow-hidden relative">
          {activeAppView === 'dashboard' && (
            <StudioDashboard
              activeProfile={activeProfile}
              heroPortrait={heroPortrait}
              settings={settings}
              socialAccounts={socialAccounts}
              activeSocialAccountId={activeSocialAccountId}
              onSelectSocialAccount={handleSelectSocialAccount}
              onOpenAddAccountModal={handleOpenAddAccountModal}
              onOpenApp={handleOpenApp}
              onOpenPdfSuite={handleOpenPdfSuite}
              onOpenOpenSourceHub={handleOpenOpenSourceHub}
              onOpenDictation={handleOpenDictation}
              onOpenAvatarModal={() => handleOpenAvatarModal('hero-portrait')}
              onPickAvatar={() => handlePickAvatar('hero-portrait')}
              onAvatarSaved={(dataUrl) => handleAvatarSaved(dataUrl, 'hero-portrait')}
              onSaveScratchpad={handleSaveScratchpad}
              onOpenProfileSwitcher={() => setIsProfileSwitcherOpen(true)}
              onLockApp={() => {
                setIsLocked(true);
                handleHomeClick();
              }}
              onToggleFavoriteAccount={(id) => {
                const acc = socialAccounts.find((a) => a.id === id);
                if (acc) {
                  handleUpdateSocialAccount(id, { isFavorite: !acc.isFavorite });
                }
              }}
            />
          )}

          {activeAppView === 'pdf-suite' && <OfflinePdfSuite />}

          {activeAppView === 'studio-sheets' && <StudioSheets />}

          {activeAppView === 'studio-invoices' && <StudioInvoices />}

          <div className={activeAppView === 'media-studio' ? 'block h-full' : 'hidden'}>
            <MediaStudio isActive={activeAppView === 'media-studio'} />
          </div>

          {activeAppView === 'opensource-hub' && (
            <OpenSourceHub
              settings={settings}
              onOpenApp={handleOpenApp}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onOpenDictation={handleOpenDictation}
            />
          )}

          {activeAppView === 'dictation' && (
            <DictationScratchpad
              onAppendToScratchpad={(text) => {
                const updated = (settings.scratchpad || '') + text;
                handleSaveScratchpad(updated);
              }}
            />
          )}

          {/* When activeAppView === 'browser' or 'social', WebContentsView attaches natively here */}
        </main>
      </div>

      {/* Non-Blocking Background Download Drawer & In-App Media Player */}
      <VideoDownloaderModal
        isOpen={isDownloaderOpen}
        onClose={() => setIsDownloaderOpen(false)}
        initialUrl={downloaderUrl}
      />

      {/* Modals & Overlays */}
      <CaptureModal isOpen={isCaptureOpen} onClose={() => setIsCaptureOpen(false)} />
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        items={commandItems}
        onOpenUrl={handleNavigate}
      />

      <ProfileSwitcher
        isOpen={isProfileSwitcherOpen}
        onClose={() => setIsProfileSwitcherOpen(false)}
        profiles={profiles}
        activeProfile={activeProfile}
        heroPortrait={heroPortrait}
        onSelectProfile={handleSelectProfile}
        onAddProfile={handleAddProfile}
        onUpdateProfile={handleUpdateProfile}
        onDeleteProfile={handleDeleteProfile}
        onSignInGmail={handleSignInGmail}
        onOpenAvatarModal={(pId) => {
          setIsProfileSwitcherOpen(false);
          handleOpenAvatarModal(pId);
        }}
        onPickAvatar={(pId) => {
          setIsProfileSwitcherOpen(false);
          handlePickAvatar(pId);
        }}
        onAvatarSaved={handleAvatarSaved}
      />

      <AvatarUploadModal
        isOpen={isAvatarModalOpen}
        onClose={() => setIsAvatarModalOpen(false)}
        targetId={avatarTargetId}
        targetName={avatarTargetName}
        onSuccess={handleAvatarSaved}
        profiles={profiles}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        activeProfileId={activeProfile.id}
        onSaveSettings={async (updates) => {
          const next = { ...settings, ...updates };
          setSettings(next);
          if (window.akbStudio) {
            await window.akbStudio.saveSettings(updates);
          }
        }}
      />

      {chatPopups.length > 0 && (
        <div className="fixed top-20 right-4 z-[80] flex flex-col gap-2 w-[320px] pointer-events-none">
          {chatPopups.map((popup) => (
            <button
              key={popup.id}
              onClick={() => {
                if (popup.accountId) void handleSelectSocialAccount(popup.accountId);
                setChatPopups((prev) => prev.filter((item) => item.id !== popup.id));
              }}
              className="pointer-events-auto text-left rounded-2xl border border-studio-borderDark bg-studio-cardDark/95 backdrop-blur px-4 py-3 shadow-xl hover:bg-studio-slateDark transition-colors"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[11px] font-semibold text-studio-emerald truncate">{popup.accountName}</span>
                <span className="text-[10px] text-slate-400">{new Date(popup.timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
              </div>
              <div className="text-xs font-semibold text-white truncate">{popup.sender}</div>
              <div className="text-[11px] text-slate-300 line-clamp-2 mt-0.5">{popup.text}</div>
            </button>
          ))}
        </div>
      )}

      {/* Native Touch ID & PIN Fallback Lock Screen */}
      <ErrorBoundary>
        <LockScreen
          isLocked={isLocked}
          heroPortrait={heroPortrait}
          onUnlock={() => {
            setIsLocked(false);
            if (window.akbStudio && typeof window.akbStudio.setLocked === 'function') {
              window.akbStudio.setLocked(false);
            }
          }}
        />
      </ErrorBoundary>
    </div>
  );
};
