import React, { useState, useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { LeftRail } from './components/LeftRail';
import { StudioDashboard } from './pages/StudioDashboard';
import { OfflinePdfSuite } from './pages/OfflinePdfSuite';
import { OpenSourceHub } from './pages/OpenSourceHub';
import { DictationScratchpad } from './pages/DictationScratchpad';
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

  // Navigation & View State
  const [activeAppView, setActiveAppView] = useState<
    'dashboard' | 'pdf-suite' | 'opensource-hub' | 'dictation' | 'browser' | 'social'
  >('dashboard');
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [isSplitScreen, setIsSplitScreen] = useState(false);

  // Appearance & Assets
  const [theme, setTheme] = useState<'daylight' | 'emerald'>('emerald');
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
    isAddAccountModalOpen;
  const isInternalView = activeAppView !== 'browser' && activeAppView !== 'social';

  // Synchronize lock state with Electron ViewsManager
  useEffect(() => {
    if (window.akbStudio && typeof window.akbStudio.setLocked === 'function') {
      window.akbStudio.setLocked(isLocked);
    }
  }, [isLocked]);

  useEffect(() => {
    if (!window.akbStudio) return;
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

  // Update theme class on HTML element
  useEffect(() => {
    if (theme === 'emerald') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const handleToggleTheme = async () => {
    const nextTheme = theme === 'emerald' ? 'daylight' : 'emerald';
    setTheme(nextTheme);
    if (window.akbStudio) {
      await window.akbStudio.saveSettings({ theme: nextTheme });
    }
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

  const handleOpenApp = (appId: string, url?: string, title?: string) => {
    if (url) {
      const existingTab = tabs.find(
        (t) => t.profileId === activeProfile.id && (t.url === url || t.url.startsWith(url))
      );
      if (existingTab) {
        handleSelectTab(existingTab.id);
      } else {
        handleCreateNewTab(url);
      }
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

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-studio-light dark:bg-studio-dark text-slate-800 dark:text-slate-100 antialiased font-sans">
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
        onOpenSettings={() => setIsSettingsOpen(true)}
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
          onOpenOpenSourceHub={handleOpenOpenSourceHub}
          onOpenDictation={handleOpenDictation}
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
