import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Clock,
  Camera,
  Copy,
  Check,
  Sparkles,
  ExternalLink,
  Plus,
  ArrowUpRight,
  ShieldCheck,
  FolderLock,
  Layers,
  Wand2,
  FileText,
  Boxes,
  Zap,
  Globe,
  Mail,
  Users,
  Lock,
  Star,
  MessageCircle,
} from 'lucide-react';
import { Profile, AppSettings, SocialAccount, SocialPlatformId } from '../types';
import { getAccraTimeInfo } from '../utils/time';
import {
  CanvaIcon,
  PinterestIcon,
  XToolIcon,
  PdfSuiteIcon,
  WhatsAppIcon,
  FacebookIcon,
  MessengerIcon,
  InstagramIcon,
  TikTokIcon,
  TelegramIcon,
  SnapchatIcon,
  XIcon,
  PostizIcon,
  OpenWhisprIcon,
  AppFlowyIcon,
  NocoDbIcon,
  VoiceStudioIcon,
  SeedVR2Icon,
  IconProps,
} from '../components/SocialIcons';

interface StudioDashboardProps {
  activeProfile: Profile;
  heroPortrait: string;
  settings: AppSettings;
  socialAccounts?: SocialAccount[];
  activeSocialAccountId?: string | null;
  onSelectSocialAccount?: (accountId: string) => void;
  onOpenAddAccountModal?: (platformId?: SocialPlatformId) => void;
  onOpenApp: (appId: string, url?: string, title?: string) => void;
  onOpenPdfSuite: () => void;
  onOpenOpenSourceHub: () => void;
  onOpenDictation: () => void;
  onOpenAvatarModal: () => void;
  onPickAvatar?: () => void;
  onAvatarSaved?: (dataUrl: string) => void;
  onSaveScratchpad: (content: string) => void;
  onOpenProfileSwitcher?: () => void;
  onLockApp?: () => void;
  onToggleFavoriteAccount?: (accountId: string) => void;
}

export const StudioDashboard: React.FC<StudioDashboardProps> = ({
  activeProfile,
  heroPortrait,
  settings,
  socialAccounts = [],
  activeSocialAccountId = null,
  onSelectSocialAccount,
  onOpenAddAccountModal,
  onOpenApp,
  onOpenPdfSuite,
  onOpenOpenSourceHub,
  onOpenDictation,
  onOpenAvatarModal,
  onPickAvatar,
  onAvatarSaved,
  onSaveScratchpad,
  onOpenProfileSwitcher,
  onLockApp,
  onToggleFavoriteAccount,
}) => {
  const [timeInfo, setTimeInfo] = useState(getAccraTimeInfo());
  const [searchQuery, setSearchQuery] = useState('');
  const [scratchpad, setScratchpad] = useState(settings.scratchpad || '');
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeInfo(getAccraTimeInfo());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleHeroPhotoClick = async () => {
    if (window.akbStudio && typeof window.akbStudio.pickAvatarDialog === 'function') {
      try {
        const dataUrl = await window.akbStudio.pickAvatarDialog('hero-portrait');
        if (dataUrl) {
          if (onAvatarSaved) {
            onAvatarSaved(dataUrl);
          } else if (onPickAvatar) {
            onPickAvatar();
          }
          return;
        }
      } catch (err) {
        console.warn('Native picker notice, falling back to HTML input:', err);
        fileInputRef.current?.click();
      }
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleDirectFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      if (window.akbStudio && typeof window.akbStudio.saveAvatar === 'function') {
        const saved = await window.akbStudio.saveAvatar('hero-portrait', dataUrl, file.type || 'image/png');
        if (onAvatarSaved) {
          onAvatarSaved(saved);
        } else if (onPickAvatar) {
          onPickAvatar();
        }
      } else {
        if (onAvatarSaved) {
          onAvatarSaved(dataUrl);
        } else if (onPickAvatar) {
          onPickAvatar();
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const query = searchQuery.trim();
    if (/^https?:\/\//i.test(query) || (query.includes('.') && !query.includes(' '))) {
      onOpenApp('custom-url', query.startsWith('http') ? query : `https://${query}`, 'Browser');
    } else {
      onOpenApp('google-search', `https://www.google.com/search?q=${encodeURIComponent(query)}`, `Google: ${query}`);
    }
  };

  const handleCopyPrompt = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedPromptId(id);
    setTimeout(() => setCopiedPromptId(null), 2000);
  };

  const handleScratchpadChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setScratchpad(val);
    onSaveScratchpad(val);
  };

  // Supported Platforms Metadata
  const platformsConfig: Array<{
    id: SocialPlatformId;
    name: string;
    icon: React.FC<IconProps>;
  }> = [
    { id: 'whatsapp', name: 'WhatsApp', icon: WhatsAppIcon },
    { id: 'facebook', name: 'Facebook', icon: FacebookIcon },
    { id: 'messenger', name: 'Messenger', icon: MessengerIcon },
    { id: 'instagram', name: 'Instagram', icon: InstagramIcon },
    { id: 'tiktok', name: 'TikTok', icon: TikTokIcon },
    { id: 'snapchat', name: 'Snapchat', icon: SnapchatIcon },
    { id: 'telegram', name: 'Telegram', icon: TelegramIcon },
    { id: 'x', name: 'X', icon: XIcon },
  ];

  const getPlatformIcon = (platformId: SocialPlatformId) => {
    const found = platformsConfig.find((p) => p.id === platformId);
    return found ? found.icon : Globe;
  };

  // Creative Studio apps & Open-Source Tools
  const categories: Array<{
    title: string;
    items: Array<{
      name: string;
      url?: string;
      action?: () => void;
      icon: React.FC<IconProps>;
      desc: string;
    }>;
  }> = [
    {
      title: 'Creative Studio',
      items: [
        { name: 'Canva', url: 'https://www.canva.com', icon: CanvaIcon, desc: 'Brand assets & graphics' },
        { name: 'Pinterest', url: 'https://www.pinterest.com', icon: PinterestIcon, desc: 'Visual moodboards' },
        { name: 'xTool Creative Space', url: 'https://www.xtool.com', icon: XToolIcon, desc: 'Laser craft & hardware' },
        { name: 'Offline PDF Suite', action: onOpenPdfSuite, icon: PdfSuiteIcon, desc: 'Merge, split, image to PDF' },
      ],
    },
    {
      title: 'Open-Source Studio Tools',
      items: [
        {
          name: 'Postiz',
          action: () => onOpenApp('postiz', settings.openSourceEndpoints?.postiz || 'http://localhost:3000', 'Postiz'),
          icon: PostizIcon,
          desc: 'AI Social Scheduler',
        },
        {
          name: 'OpenWhispr',
          action: onOpenDictation,
          icon: OpenWhisprIcon,
          desc: 'Voice dictation & audio workspace',
        },
        {
          name: 'AppFlowy',
          action: () => onOpenApp('appflowy', settings.openSourceEndpoints?.appflowy || 'http://localhost:8080', 'AppFlowy'),
          icon: AppFlowyIcon,
          desc: 'Wikis, docs & projects',
        },
        {
          name: 'NocoDB',
          action: () => onOpenApp('nocodb', settings.openSourceEndpoints?.nocodb || 'http://localhost:8082', 'NocoDB'),
          icon: NocoDbIcon,
          desc: 'Client & shoot tracker',
        },
        {
          name: 'VoiceStudio',
          action: () => onOpenApp('voicestudio', settings.openSourceEndpoints?.voicestudio || 'http://localhost:7860', 'VoiceStudio'),
          icon: VoiceStudioIcon,
          desc: 'Local AI voice models',
        },
        {
          name: 'SeedVR2',
          action: () => onOpenApp('seedvr2', settings.openSourceEndpoints?.seedvr2 || 'http://localhost:7865', 'SeedVR2'),
          icon: SeedVR2Icon,
          desc: 'Video & Photo upscaler',
        },
      ],
    },
  ];

  const favoriteAccounts = socialAccounts.filter((a) => a.isFavorite);

  return (
    <div className="h-full overflow-y-auto p-8 select-text">
      {/* Hidden file input for fast, non-blocking portrait upload */}
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        className="hidden"
        style={{ display: 'none' }}
        onChange={handleDirectFileInput}
      />

      <div className="max-w-6xl mx-auto space-y-8 pb-12">
        {/* HERO CARD (shape.ag / plus.im style) */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500/10 via-slate-100/80 dark:via-studio-cardDark to-emerald-500/5 border border-slate-200/80 dark:border-studio-borderDark p-8 shadow-xl dark:shadow-2xl">
          <div className="absolute top-0 right-0 w-96 h-96 bg-studio-emerald/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            {/* Left: Avatar + Greeting */}
            <div className="flex items-center gap-6">
              <div
                className="relative group cursor-pointer"
                onClick={handleHeroPhotoClick}
                title="Click to upload custom Studio Headshot portrait"
              >
                {heroPortrait ? (
                  <img
                    src={heroPortrait}
                    alt="Alfred Boateng"
                    className="w-24 h-24 rounded-2xl object-cover ring-4 ring-studio-emerald shadow-xl transition-transform group-hover:scale-105"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex flex-col items-center justify-center text-white ring-4 ring-studio-emerald shadow-xl group-hover:scale-105 transition-transform">
                    <span className="text-2xl font-black">AKB</span>
                    <span className="text-[10px] font-semibold tracking-wider uppercase opacity-90">Studio</span>
                  </div>
                )}

                <div
                  className="absolute bottom-1.5 right-1.5 p-1.5 rounded-xl bg-slate-900/80 hover:bg-studio-emerald text-white shadow-lg ring-1 ring-white/30 opacity-0 group-hover:opacity-100 transition-all pointer-events-none"
                  title="Upload Photo"
                >
                  <Camera className="w-3.5 h-3.5" />
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-studio-emerald border border-emerald-500/30">
                    <Zap className="w-3 h-3 fill-current" />
                    AKB Studio OS 2.0
                  </span>
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    • Intel Mac Pro Edition
                  </span>
                </div>
                <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {timeInfo.greeting}, Alfred Boateng
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 flex items-center gap-2">
                  <span className="font-medium text-studio-emerald">{activeProfile.name}</span>
                  <span className="text-slate-300 dark:text-slate-600">|</span>
                  <span className="text-xs font-mono text-slate-400">
                    session: persist:profile-{activeProfile.id}
                  </span>
                </p>
              </div>
            </div>

            {/* Right: Accra Live Time & Status (12-hour format with AM/PM) */}
            <div className="flex flex-col items-start md:items-end bg-white/70 dark:bg-studio-dark/70 backdrop-blur-md p-4 rounded-2xl border border-slate-200 dark:border-studio-borderDark shadow-sm min-w-[200px]">
              <div className="flex items-center gap-2 text-xs font-semibold text-studio-emerald uppercase tracking-wider">
                <Clock className="w-3.5 h-3.5" />
                <span>Accra, Ghana (GMT)</span>
              </div>
              <div className="text-3xl font-mono font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
                {timeInfo.timeString}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {timeInfo.dateString}
              </div>
            </div>
          </div>

          {/* Quick Universal Omnibox / Search */}
          <form onSubmit={handleSearchSubmit} className="mt-8 relative z-10">
            <div className="relative flex items-center">
              <Search className="absolute left-4 w-5 h-5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Google, launch an app, or enter a URL directly..."
                className="w-full pl-12 pr-28 py-3.5 text-sm rounded-2xl bg-white dark:bg-studio-slateDark border border-slate-200 dark:border-studio-borderDark text-slate-900 dark:text-white placeholder-slate-400 shadow-md focus:outline-none focus:ring-2 focus:ring-studio-emerald focus:border-transparent transition-all"
              />
              <button
                type="submit"
                className="absolute right-2 px-4 py-2 rounded-xl text-xs font-semibold bg-studio-emerald text-white hover:bg-studio-emeraldHover transition-colors shadow-sm"
              >
                Launch
              </button>
            </div>
          </form>
        </div>

        {/* ========================================================================= */}
        {/* CONFIGURED ACCOUNTS OVERVIEW (3-COLUMN SECTION + QUICK ACTION BAR)         */}
        {/* ========================================================================= */}
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-studio-emerald animate-pulse" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Configured Accounts Overview
              </h2>
            </div>
            <span className="text-xs font-medium text-slate-400">
              {socialAccounts.length} Active Partitions Mounted
            </span>
          </div>

          {/* QUICK ACTION BAR */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark shadow-sm">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Quick Actions:
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* + Add account */}
              <button
                onClick={() => onOpenAddAccountModal?.()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover text-white text-xs font-semibold shadow-sm transition-all"
                title="Add a new social media or WhatsApp account"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add account</span>
              </button>

              {/* Open Browser */}
              <button
                onClick={() => onOpenApp('browser', 'https://www.google.com', 'Browser')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-studio-dark dark:hover:bg-studio-slateDark text-slate-700 dark:text-slate-200 text-xs font-medium border border-slate-200/80 dark:border-studio-borderDark transition-all"
                title="Open a new web browser tab"
              >
                <Globe className="w-3.5 h-3.5 text-studio-emerald" />
                <span>Open Browser</span>
              </button>

              {/* Open Mail */}
              <button
                onClick={() => onOpenApp('mail', 'https://mail.google.com', 'Gmail')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-studio-dark dark:hover:bg-studio-slateDark text-slate-700 dark:text-slate-200 text-xs font-medium border border-slate-200/80 dark:border-studio-borderDark transition-all"
                title="Open Gmail in active profile partition"
              >
                <Mail className="w-3.5 h-3.5 text-rose-500" />
                <span>Open Mail</span>
              </button>

              {/* Switch Profile */}
              <button
                onClick={onOpenProfileSwitcher}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-studio-dark dark:hover:bg-studio-slateDark text-slate-700 dark:text-slate-200 text-xs font-medium border border-slate-200/80 dark:border-studio-borderDark transition-all"
                title="Switch between user workspaces"
              >
                <Users className="w-3.5 h-3.5 text-cyan-500" />
                <span>Switch Profile</span>
              </button>

              {/* Lock Workspace */}
              <button
                onClick={onLockApp}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold border border-rose-500/20 transition-all"
                title="Lock Studio OS with PIN / Touch ID"
              >
                <Lock className="w-3.5 h-3.5 text-rose-500" />
                <span>Lock Workspace</span>
              </button>
            </div>
          </div>

          {/* 3-COLUMN OVERVIEW GRID */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* COLUMN 1 — RECENT ACCOUNTS */}
            <div className="flex flex-col rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-5 shadow-sm">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-studio-borderDark mb-3">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-studio-emerald" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent Accounts</h3>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-studio-dark text-slate-500 dark:text-slate-400">
                  {socialAccounts.length} accounts
                </span>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto max-h-[320px] pr-1">
                {socialAccounts.length === 0 ? (
                  <div className="text-center py-8 text-xs text-slate-400">
                    No accounts configured yet.
                  </div>
                ) : (
                  socialAccounts.map((account) => {
                    const Icon = getPlatformIcon(account.platformId);
                    const isOpen = activeSocialAccountId === account.id;
                    return (
                      <div
                        key={account.id}
                        onClick={() => onSelectSocialAccount?.(account.id)}
                        className={`group flex items-center justify-between p-2.5 rounded-2xl border transition-all cursor-pointer ${
                          isOpen
                            ? 'bg-studio-emerald/10 border-studio-emerald shadow-sm'
                            : 'bg-slate-50 dark:bg-studio-dark/50 border-slate-200/70 dark:border-studio-borderDark/60 hover:border-studio-emerald/50 hover:bg-slate-100/80 dark:hover:bg-studio-dark'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                          <div className="w-8 h-8 rounded-xl bg-white dark:bg-studio-cardDark flex items-center justify-center border border-slate-200/60 dark:border-studio-borderDark/50 shadow-xs shrink-0 group-hover:scale-105 transition-transform">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {account.name}
                              </span>
                              {account.isFavorite && (
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 capitalize truncate block">
                              {account.platformId}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {account.unreadCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white animate-pulse">
                              {account.unreadCount}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold transition-colors ${
                              isOpen
                                ? 'bg-studio-emerald text-white'
                                : 'bg-slate-200/70 dark:bg-studio-borderDark text-slate-600 dark:text-slate-300 group-hover:bg-studio-emerald group-hover:text-white'
                            }`}
                          >
                            {isOpen ? 'Active' : 'Open'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* COLUMN 2 — FAVORITES */}
            <div className="flex flex-col rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-5 shadow-sm">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-studio-borderDark mb-3">
                <div className="flex items-center gap-2">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Favorites</h3>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  1-Click Launch
                </span>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto max-h-[320px] pr-1">
                {favoriteAccounts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-center py-10 px-4 text-xs text-slate-400 space-y-2">
                    <Star className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                    <p className="font-medium text-slate-600 dark:text-slate-300">No favorite accounts pinned yet</p>
                    <p className="text-[11px] text-slate-400">
                      Click the <span className="text-amber-400 font-bold">★</span> star on any account in the sidebar to pin it here.
                    </p>
                    {socialAccounts.length > 0 && (
                      <button
                        onClick={() => onToggleFavoriteAccount?.(socialAccounts[0].id)}
                        className="mt-2 px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-medium border border-amber-500/30 transition-all"
                      >
                        Star {socialAccounts[0].name}
                      </button>
                    )}
                  </div>
                ) : (
                  favoriteAccounts.map((account) => {
                    const Icon = getPlatformIcon(account.platformId);
                    return (
                      <div
                        key={account.id}
                        onClick={() => onSelectSocialAccount?.(account.id)}
                        className="group flex items-center justify-between p-2.5 rounded-2xl bg-slate-50 dark:bg-studio-dark/50 border border-slate-200/70 dark:border-studio-borderDark/60 hover:border-amber-400/60 hover:bg-amber-500/5 transition-all cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                          <div className="w-8 h-8 rounded-xl bg-white dark:bg-studio-cardDark flex items-center justify-center border border-slate-200/60 dark:border-studio-borderDark/50 shadow-xs shrink-0 group-hover:scale-105 transition-transform">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {account.name}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-400 capitalize truncate block">
                              {account.platformId}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {account.unreadCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white animate-pulse">
                              {account.unreadCount}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectSocialAccount?.(account.id);
                            }}
                            className="px-2.5 py-1 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover text-white text-[11px] font-semibold shadow-xs flex items-center gap-1 transition-all"
                          >
                            <span>Launch</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* COLUMN 3 — PLATFORMS SUMMARY GRID */}
            <div className="flex flex-col rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-5 shadow-sm">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-studio-borderDark mb-3">
                <div className="flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-studio-emerald" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Platforms Summary</h3>
                </div>
                <span className="text-[11px] font-mono text-slate-400">8 platforms</span>
              </div>

              <div className="grid grid-cols-2 gap-2 flex-1 overflow-y-auto max-h-[320px] pr-1">
                {platformsConfig.map((platform) => {
                  const Icon = platform.icon;
                  const matching = socialAccounts.filter((a) => a.platformId === platform.id);
                  const count = matching.length;
                  const unread = matching.reduce((sum, a) => sum + (a.unreadCount || 0), 0);

                  return (
                    <div
                      key={platform.id}
                      onClick={() => {
                        if (count > 0) {
                          onSelectSocialAccount?.(matching[0].id);
                        } else {
                          onOpenAddAccountModal?.(platform.id);
                        }
                      }}
                      className="group flex flex-col justify-between p-3 rounded-2xl bg-slate-50 dark:bg-studio-dark/50 border border-slate-200/70 dark:border-studio-borderDark/60 hover:border-studio-emerald hover:bg-studio-emerald/5 transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <div className="w-7 h-7 rounded-lg bg-white dark:bg-studio-cardDark flex items-center justify-center border border-slate-200/50 dark:border-studio-borderDark/40 group-hover:scale-110 transition-transform shadow-xs">
                          <Icon className="w-4 h-4" />
                        </div>
                        {unread > 0 ? (
                          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-500 text-white animate-pulse">
                            {unread}
                          </span>
                        ) : count > 0 ? (
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        ) : (
                          <span className="text-[10px] text-slate-400 group-hover:text-studio-emerald">+ Add</span>
                        )}
                      </div>

                      <div className="mt-2">
                        <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100 group-hover:text-studio-emerald transition-colors truncate">
                          {platform.name}
                        </h4>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {count === 1 ? '1 account' : `${count} accounts`}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* 1-CLICK APP CATEGORIES WITH OFFICIAL BRAND SVG ICONS */}
        <div className="space-y-6">
          {categories.map((category) => (
            <div key={category.title} className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1">
                {category.title}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {category.items.map((item) => {
                  const BrandIcon = item.icon;
                  return (
                    <div
                      key={item.name}
                      onClick={() => {
                        if (item.action) {
                          item.action();
                        } else if (item.url) {
                          onOpenApp(item.name.toLowerCase().replace(/\s+/g, '-'), item.url, item.name);
                        }
                      }}
                      className="group flex flex-col justify-between p-4 rounded-2xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark hover:border-studio-emerald dark:hover:border-studio-emerald hover:shadow-lg transition-all cursor-pointer"
                    >
                      <div className="flex items-start justify-between">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-slate-50 dark:bg-studio-dark/60 border border-slate-200/50 dark:border-studio-borderDark/40 group-hover:scale-105 transition-transform shadow-sm">
                          <BrandIcon className="w-7 h-7 drop-shadow-sm" />
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 group-hover:text-studio-emerald transition-all" />
                      </div>
                      <div className="mt-4">
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-studio-emerald transition-colors">
                          {item.name}
                        </h4>
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* PERSISTENT SCRATCHPAD & PROMPT VAULT */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          {/* Daily Quick Scratchpad */}
          <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-md flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-studio-borderDark mb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-studio-emerald" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Studio Scratchpad</h3>
              </div>
              <span className="text-[11px] font-mono text-slate-400">Auto-saved to disk</span>
            </div>
            <textarea
              value={scratchpad}
              onChange={handleScratchpadChange}
              placeholder="Jot down client notes, shoot shotlists, hashtags, or ideas..."
              className="w-full flex-1 min-h-[180px] text-xs font-mono bg-slate-50/50 dark:bg-studio-dark/50 p-3 rounded-xl border border-slate-200 dark:border-studio-borderDark/60 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-studio-emerald resize-none"
            />
          </div>

          {/* Studio Prompt Vault */}
          <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-md flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-studio-borderDark mb-3">
              <div className="flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-studio-emerald" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Studio Prompt Vault</h3>
              </div>
              <span className="text-[11px] font-medium text-studio-emerald">1-Click Copy</span>
            </div>

            <div className="space-y-2.5 overflow-y-auto max-h-[180px] pr-1">
              {(settings.promptVault || []).map((prompt) => (
                <div
                  key={prompt.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-studio-dark/60 border border-slate-200 dark:border-studio-borderDark/50 hover:border-studio-emerald transition-colors"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {prompt.title}
                    </span>
                    <button
                      onClick={() => handleCopyPrompt(prompt.id, prompt.content)}
                      className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-studio-emerald transition-colors"
                    >
                      {copiedPromptId === prompt.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-studio-emerald" />
                          <span className="text-studio-emerald font-medium">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 font-mono">
                    {prompt.content}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
