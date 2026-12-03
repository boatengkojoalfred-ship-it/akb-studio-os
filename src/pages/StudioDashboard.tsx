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
  Mic,
  Send,
} from 'lucide-react';
import { Profile, AppSettings, SocialAccount, SocialPlatformId } from '../types';
import { getAccraTimeInfo } from '../utils/time';
import { INITIAL_PROMPTS, PromptItem } from '../components/StudioVaultHub';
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
  const [vaultPrompts, setVaultPrompts] = useState<PromptItem[]>(() => {
    try {
      const saved = localStorage.getItem('akb_studio_prompt_vault_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // Ignore storage errors
    }
    const existing: PromptItem[] = (settings.promptVault || []).map((p) => ({
      id: p.id,
      title: p.title,
      tag: 'AKB Studio',
      body: p.content,
    }));
    const existingIds = new Set(existing.map((p) => p.id));
    return [...existing, ...INITIAL_PROMPTS.filter((p) => !existingIds.has(p.id))];
  });
  const [promptFilter, setPromptFilter] = useState<string>('All');
  const [showAddPrompt, setShowAddPrompt] = useState(false);
  const [newPromptTitle, setNewPromptTitle] = useState('');
  const [newPromptTag, setNewPromptTag] = useState<PromptItem['tag']>('Faith Avenue');
  const [newPromptBody, setNewPromptBody] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem('akb_studio_prompt_vault_v1', JSON.stringify(vaultPrompts));
    } catch {
      // Ignore storage quota errors
    }
  }, [vaultPrompts]);

  const handleCreateVaultPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromptTitle.trim() || !newPromptBody.trim()) return;
    const created: PromptItem = {
      id: `p-${Date.now()}`,
      title: newPromptTitle.trim(),
      tag: newPromptTag,
      body: newPromptBody.trim(),
    };
    setVaultPrompts((prev) => [created, ...prev]);
    setNewPromptTitle('');
    setNewPromptBody('');
    setShowAddPrompt(false);
  };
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
        badge?: string;
      }>;
  }> = [
    {
      title: 'Creative Studio',
      items: [
        { name: 'Canva', url: 'https://www.canva.com', icon: CanvaIcon, desc: 'Brand assets & graphics', badge: 'Web App' },
        { name: 'Pinterest', url: 'https://www.pinterest.com', icon: PinterestIcon, desc: 'Visual moodboards', badge: 'Web App' },
        { name: 'xTool Creative Space', url: 'https://www.xtool.com', icon: XToolIcon, desc: 'Laser craft & hardware', badge: 'Web App' },
        { name: 'Offline PDF Suite', action: onOpenPdfSuite, icon: PdfSuiteIcon, desc: 'Merge, split, image to PDF', badge: 'Local App' },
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
          badge: 'Web App · Install',
        },
        {
          name: 'OpenWhispr',
          action: () => onOpenApp('openwhispr', settings.openSourceEndpoints?.openwhispr || 'http://localhost:8000', 'OpenWhispr'),
          icon: OpenWhisprIcon,
          desc: 'Voice dictation & audio workspace',
          badge: 'Local App · Install',
        },
        {
          name: 'AppFlowy',
          action: () => onOpenApp('appflowy', settings.openSourceEndpoints?.appflowy || 'http://localhost:8080', 'AppFlowy'),
          icon: AppFlowyIcon,
          desc: 'Wikis, docs & projects',
          badge: 'Local App · Install',
        },
        {
          name: 'NocoDB',
          action: () => onOpenApp('nocodb', settings.openSourceEndpoints?.nocodb || 'http://localhost:8082', 'NocoDB'),
          icon: NocoDbIcon,
          desc: 'Client & shoot tracker',
          badge: 'Web App · Install',
        },
        {
          name: 'VoiceStudio',
          action: () => onOpenApp('voicestudio', settings.openSourceEndpoints?.voicestudio || 'http://localhost:7860', 'VoiceStudio'),
          icon: VoiceStudioIcon,
          desc: 'Local AI voice models',
          badge: 'Local App · Install',
        },
        {
          name: 'SeedVR2',
          action: () => onOpenApp('seedvr2', settings.openSourceEndpoints?.seedvr2 || 'http://localhost:7865', 'SeedVR2'),
          icon: SeedVR2Icon,
          desc: 'Video & Photo upscaler',
          badge: 'Web App · Install',
        },
        {
          name: 'Cap',
          action: () => onOpenApp('cap', '', 'Cap'),
          icon: Camera,
          desc: 'Recorder & timeline editor',
          badge: 'Local App · Install',
        },
        {
          name: 'Handy',
          action: () => onOpenApp('handy', '', 'Handy'),
          icon: Mic,
          desc: 'Private push-to-talk dictation',
          badge: 'Local App · Install',
        },
        {
          name: 'LocalSend',
          action: () => onOpenApp('localsend', '', 'LocalSend'),
          icon: Send,
          desc: 'AirDrop-style file transfer',
          badge: 'Local App · Install',
        },
        {
          name: 'Open WebUI',
          action: () => onOpenApp('open-webui', 'http://localhost:3001', 'Open WebUI'),
          icon: Globe,
          desc: 'Ollama & local model workspace',
          badge: 'Web App · Install',
        },
        {
          name: 'LibreChat',
          action: () => onOpenApp('librechat', 'http://localhost:3002', 'LibreChat'),
          icon: MessageCircle,
          desc: 'Multi-model AI chat hub',
          badge: 'Web App · Install',
        },
        {
          name: 'Open Notebook',
          action: () => onOpenApp('open-notebook', 'http://localhost:8502', 'Open Notebook'),
          icon: FileText,
          desc: 'Private research & podcasts',
          badge: 'Web App · Install',
        },
        {
          name: 'Vane',
          action: () => onOpenApp('vane', 'http://localhost:3000', 'Vane'),
          icon: Search,
          desc: 'Private AI answering engine',
          badge: 'Web App · Install',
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
            <div
              className="flex flex-col items-start md:items-end bg-[#0b1220] backdrop-blur-md p-4 rounded-2xl border border-slate-800 shadow-sm min-w-[200px]"
              style={{ backgroundColor: '#0b1220' }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-studio-emerald uppercase tracking-wider">
                <Clock className="w-3.5 h-3.5" />
                <span>Accra, Ghana (GMT)</span>
              </div>
              <div className="text-3xl font-mono font-bold tracking-tight text-slate-100 mt-0.5">
                {timeInfo.timeString}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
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
            <div
              className="flex flex-col rounded-3xl bg-[#0f172a] border border-slate-800 p-5 text-slate-100 shadow-sm"
              style={{ backgroundColor: '#0f172a' }}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-studio-emerald" />
                  <h3 className="text-sm font-bold text-slate-100">Recent Accounts</h3>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-300">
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
                            : 'bg-[#0b1220] border-slate-800 hover:border-studio-emerald/50 hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                          <div className="w-8 h-8 rounded-xl bg-[#0b1220] flex items-center justify-center border border-slate-800 shadow-xs shrink-0 group-hover:scale-105 transition-transform">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-100 truncate">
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
            <div
              className="flex flex-col rounded-3xl bg-[#0f172a] border border-slate-800 p-5 text-slate-100 shadow-sm"
              style={{ backgroundColor: '#0f172a' }}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3">
                <div className="flex items-center gap-2">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <h3 className="text-sm font-bold text-slate-100">Favorites</h3>
                </div>
                <span className="rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-300">
                  1-Click Launch
                </span>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto max-h-[320px] pr-1">
                {favoriteAccounts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-center py-10 px-4 text-xs text-slate-400 space-y-2">
                    <Star className="w-8 h-8 text-slate-600" />
                    <p className="font-medium text-slate-300">No favorite accounts pinned yet</p>
                    <p className="text-[11px] text-slate-400">
                      Click the <span className="text-amber-400 font-bold">★</span> star on any account in the sidebar to pin it here.
                    </p>
                    {socialAccounts.length > 0 && (
                      <button
                        onClick={() => onToggleFavoriteAccount?.(socialAccounts[0].id)}
                        className="mt-2 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-medium border border-rose-500/40 transition-all"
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
                        className="group flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 transition hover:border-rose-500/40 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                          <div className="w-8 h-8 rounded-xl bg-slate-900/90 flex items-center justify-center border border-slate-800 shrink-0 group-hover:scale-105 transition-transform">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
                              <span className="text-xs font-semibold text-slate-100 truncate">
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
                            className="ml-1 shrink-0 rounded-md border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25"
                          >
                            Launch →
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* COLUMN 3 — PLATFORMS SUMMARY GRID */}
            <div
              className="flex flex-col rounded-3xl bg-[#0f172a] border border-slate-800 p-5 text-slate-100 shadow-sm"
              style={{ backgroundColor: '#0f172a' }}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3">
                <div className="flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-studio-emerald" />
                  <h3 className="text-sm font-bold text-slate-100">Platforms Summary</h3>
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
                      className="group flex flex-col justify-between p-3 rounded-2xl bg-[#0b1220] border border-slate-800 hover:border-studio-emerald hover:bg-studio-emerald/5 transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <div className="w-7 h-7 rounded-lg bg-[#0b1220] flex items-center justify-center border border-slate-800 group-hover:scale-110 transition-transform shadow-xs">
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
                        <h4 className="text-xs font-semibold text-slate-100 group-hover:text-studio-emerald transition-colors truncate">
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
                      className="group flex flex-col justify-between p-4 rounded-2xl bg-slate-900/80 border border-white/10 hover:border-studio-emerald hover:shadow-lg transition-all cursor-pointer"
                    >
                      <div className="flex items-start justify-between">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-slate-800/90 border border-white/10 group-hover:scale-105 transition-transform shadow-sm">
                          <BrandIcon className="w-7 h-7 drop-shadow-sm" />
                        </div>
                        <div className="flex items-center gap-1.5">
                          {item.name === 'OpenWhispr' && (
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                onOpenDictation();
                              }}
                              className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 transition-colors"
                              title="Open built-in dictation"
                            >
                              Built-in
                            </button>
                          )}
                          <ArrowUpRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 group-hover:text-studio-emerald transition-all" />
                        </div>
                      </div>
                      <div className="mt-4">
                        <h4 className="text-sm font-semibold text-slate-100 group-hover:text-studio-emerald transition-colors">
                          {item.name}
                        </h4>
                        <p className="text-xs text-slate-300 mt-0.5">
                          {item.desc}
                        </p>
                        {item.badge && (
                          <span className="mt-2 inline-flex text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-studio-emerald/10 text-studio-emerald border border-studio-emerald/25">
                            {item.badge}
                          </span>
                        )}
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
          <div className="rounded-3xl bg-slate-900/80 border border-white/10 p-6 shadow-md flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-studio-emerald" />
                <h3 className="text-sm font-bold text-slate-100">Studio Scratchpad</h3>
              </div>
              <span className="text-[11px] font-mono text-slate-400">Auto-saved to disk</span>
            </div>
            <textarea
              value={scratchpad}
              onChange={handleScratchpadChange}
              placeholder="Jot down client notes, shoot shotlists, hashtags, or ideas..."
              className="w-full flex-1 min-h-[180px] text-xs font-mono bg-slate-950/70 border-white/10 text-slate-100 p-3 rounded-xl border placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-studio-emerald resize-none"
            />
          </div>

          {/* Studio Prompt Vault */}
          <div
            className="rounded-3xl bg-[#0f172a] border border-slate-800 p-6 text-slate-100 shadow-md flex flex-col"
            style={{ backgroundColor: '#0f172a' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800 mb-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Wand2 className="w-4 h-4 text-amber-400 mr-1" />
                <h3 className="text-sm font-bold text-slate-100 mr-2">Studio Prompt Vault</h3>
                {['All', 'Faith Avenue', 'PlusLab', 'AKB Studio', 'Media / AI'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setPromptFilter(tag)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                      promptFilter === tag
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowAddPrompt((prev) => !prev)}
                className="rounded-md bg-rose-500 px-3 py-1 text-xs font-semibold text-white transition hover:bg-rose-600"
              >
                {showAddPrompt ? 'Cancel' : '+ Add Prompt'}
              </button>
            </div>

            {showAddPrompt && (
              <form
                onSubmit={handleCreateVaultPrompt}
                className="mb-3 space-y-2 rounded-xl border border-slate-700 bg-[#0b1220] p-3"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={newPromptTitle}
                    onChange={(e) => setNewPromptTitle(e.target.value)}
                    placeholder="Prompt title (e.g., Ultrasound Promo Flyer)"
                    className="sm:col-span-2 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                    required
                  />
                  <select
                    value={newPromptTag}
                    onChange={(e) => setNewPromptTag(e.target.value as PromptItem['tag'])}
                    className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    <option value="Faith Avenue">Faith Avenue</option>
                    <option value="PlusLab">PlusLab</option>
                    <option value="AKB Studio">AKB Studio</option>
                    <option value="Media / AI">Media / AI</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={newPromptBody}
                  onChange={(e) => setNewPromptBody(e.target.value)}
                  placeholder="Write your reusable prompt..."
                  className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  required
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    Save Prompt
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5 overflow-y-auto max-h-[200px] pr-1">
              {(promptFilter === 'All'
                ? vaultPrompts
                : vaultPrompts.filter((p) => p.tag === promptFilter)
              ).map((prompt) => (
                <div
                  key={prompt.id}
                  className="p-3 rounded-xl bg-[#0b1220] text-slate-100 border border-slate-800 hover:border-amber-500/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold text-slate-100 truncate">
                        {prompt.title}
                      </span>
                      <span className="shrink-0 rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                        {prompt.tag}
                      </span>
                    </div>
                    <button
                      onClick={() => handleCopyPrompt(prompt.id, prompt.body)}
                      className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-amber-300 transition-colors shrink-0"
                    >
                      {copiedPromptId === prompt.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400 font-medium">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 line-clamp-2 font-mono">
                    {prompt.body}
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
