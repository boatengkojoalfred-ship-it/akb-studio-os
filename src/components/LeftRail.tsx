import React, { useState, useEffect } from 'react';
import {
  Settings,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Bell,
  Check,
  X,
  MessageCircle,
  Lock,
  Star,
  Edit2,
} from 'lucide-react';
import {
  WhatsAppIcon,
  FacebookIcon,
  MessengerIcon,
  InstagramIcon,
  TikTokIcon,
  TelegramIcon,
  SnapchatIcon,
  XIcon,
  PdfSuiteIcon,
  OpenSourceHubIcon,
  OpenWhisprIcon,
} from './SocialIcons';
import { SocialAccount, SocialPlatformId } from '../types';

interface LeftRailProps {
  socialAccounts: SocialAccount[];
  activeSocialAccountId: string | null;
  activeAppId: string | null;
  isExpanded: boolean;
  isAddModalOpenProp?: boolean;
  initialPlatformForAdd?: SocialPlatformId;
  onToggleExpand: () => void;
  onSelectSocialAccount: (accountId: string) => void;
  onAddSocialAccount: (platformId: SocialPlatformId, name: string, customUrl?: string) => void;
  onUpdateSocialAccount: (accountId: string, updates: Partial<SocialAccount>) => void;
  onDeleteSocialAccount: (accountId: string) => void;
  onModalOpenChange?: (isOpen: boolean) => void;
  onCloseAddModalProp?: () => void;
  onOpenPdfSuite: () => void;
  onOpenOpenSourceHub: () => void;
  onOpenDictation: () => void;
  onOpenSettings: () => void;
  onLockApp?: () => void;
}

export const LeftRail: React.FC<LeftRailProps> = ({
  socialAccounts,
  activeSocialAccountId,
  activeAppId,
  isExpanded,
  isAddModalOpenProp,
  initialPlatformForAdd,
  onToggleExpand,
  onSelectSocialAccount,
  onAddSocialAccount,
  onUpdateSocialAccount,
  onDeleteSocialAccount,
  onModalOpenChange,
  onCloseAddModalProp,
  onOpenPdfSuite,
  onOpenOpenSourceHub,
  onOpenDictation,
  onOpenSettings,
  onLockApp,
}) => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<SocialPlatformId>('whatsapp');
  const [newAccountName, setNewAccountName] = useState('');
  const [customAccountUrl, setCustomAccountUrl] = useState('');
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editingAccountName, setEditingAccountName] = useState('');

  useEffect(() => {
    if (isAddModalOpenProp) {
      if (initialPlatformForAdd) {
        setSelectedPlatform(initialPlatformForAdd);
      }
      setIsAddModalOpen(true);
      onModalOpenChange?.(true);
      if (window.akbStudio && typeof window.akbStudio.setOverlayActive === 'function') {
        window.akbStudio.setOverlayActive(true);
      }
    }
  }, [isAddModalOpenProp, initialPlatformForAdd]);

  const platformsConfig: Array<{
    id: SocialPlatformId;
    name: string;
    icon: React.FC<{ className?: string; style?: React.CSSProperties }>;
    defaultUrl: string;
    placeholder: string;
  }> = [
    {
      id: 'whatsapp',
      name: 'WhatsApp',
      icon: WhatsAppIcon,
      defaultUrl: 'https://web.whatsapp.com',
      placeholder: 'e.g. Glow number, 0257040067, UK SIM...',
    },
    {
      id: 'facebook',
      name: 'Facebook',
      icon: FacebookIcon,
      defaultUrl: 'https://www.facebook.com',
      placeholder: 'e.g. Main Page, Business Page...',
    },
    {
      id: 'messenger',
      name: 'Messenger',
      icon: MessengerIcon,
      defaultUrl: 'https://www.messenger.com',
      placeholder: 'e.g. Support Inbox, Personal...',
    },
    {
      id: 'instagram',
      name: 'Instagram',
      icon: InstagramIcon,
      defaultUrl: 'https://www.instagram.com',
      placeholder: 'e.g. @akbstudio, @personal...',
    },
    {
      id: 'tiktok',
      name: 'TikTok',
      icon: TikTokIcon,
      defaultUrl: 'https://www.tiktok.com',
      placeholder: 'e.g. @akbcreatives, Viral Clips...',
    },
    {
      id: 'snapchat',
      name: 'Snapchat',
      icon: SnapchatIcon,
      defaultUrl: 'https://web.snapchat.com',
      placeholder: 'e.g. Studio Snap, Personal...',
    },
    {
      id: 'telegram',
      name: 'Telegram',
      icon: TelegramIcon,
      defaultUrl: 'https://web.telegram.org',
      placeholder: 'e.g. Broadcast Channel, Private...',
    },
    {
      id: 'x',
      name: 'X',
      icon: XIcon,
      defaultUrl: 'https://x.com',
      placeholder: 'e.g. @BoatengAlfred, Studio X...',
    },
  ];

  const totalUnreadCount = socialAccounts.reduce((acc, curr) => acc + (curr.unreadCount || 0), 0);

  const handleOpenAddModal = (platformId?: SocialPlatformId) => {
    if (platformId) setSelectedPlatform(platformId);
    setNewAccountName('');
    setCustomAccountUrl('');
    setIsAddModalOpen(true);
    onModalOpenChange?.(true);
    if (window.akbStudio && typeof window.akbStudio.setOverlayActive === 'function') {
      window.akbStudio.setOverlayActive(true);
    }
  };

  const handleCloseAddModal = () => {
    setIsAddModalOpen(false);
    onModalOpenChange?.(false);
    onCloseAddModalProp?.();
    if (window.akbStudio && typeof window.akbStudio.setOverlayActive === 'function') {
      window.akbStudio.setOverlayActive(false);
    }
  };

  const handleSaveRename = (accountId: string) => {
    if (editingAccountName.trim()) {
      onUpdateSocialAccount(accountId, { name: editingAccountName.trim() });
    }
    setEditingAccountId(null);
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccountName.trim()) return;
    onAddSocialAccount(selectedPlatform, newAccountName.trim(), customAccountUrl.trim() || undefined);
    handleCloseAddModal();
    setNewAccountName('');
    setCustomAccountUrl('');
  };

  return (
    <>
      <aside
        className={`${
          isExpanded ? 'w-[260px]' : 'w-[68px]'
        } h-[calc(100vh-84px)] bg-slate-100/95 dark:bg-studio-dark/95 border-r border-slate-200 dark:border-studio-borderDark flex flex-col justify-between select-none z-20 shrink-0 transition-all duration-200 overflow-hidden`}
      >
        {/* Top Header: Title / Collapse Toggle */}
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-200/80 dark:border-studio-borderDark/80">
          {isExpanded ? (
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Accounts & Platforms
                </span>
                {totalUnreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold animate-pulse">
                    {totalUnreadCount}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleOpenAddModal()}
                  className="p-1 rounded-lg text-studio-emerald hover:bg-studio-emerald/10 transition-colors"
                  title="Add New Account"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  onClick={onToggleExpand}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-studio-slateDark transition-colors"
                  title="Collapse Sidebar"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center w-full">
              <button
                onClick={onToggleExpand}
                className="relative p-1.5 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-studio-slateDark transition-colors"
                title="Expand Accounts Sidebar"
              >
                <ChevronRight className="w-4 h-4" />
                {totalUnreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full ring-2 ring-white dark:ring-studio-dark animate-pulse" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Platforms & Multi-Accounts List */}
        <div className="flex-1 overflow-y-auto no-scrollbar py-2 px-2 space-y-3">
          {isExpanded ? (
            // EXPANDED VIEW: Grouped by Platform with Multiple Accounts
            <div className="space-y-3">
              {platformsConfig.map((platform) => {
                const Icon = platform.icon;
                const accounts = socialAccounts.filter((a) => a.platformId === platform.id);
                const platformUnread = accounts.reduce((acc, a) => acc + (a.unreadCount || 0), 0);

                return (
                  <div key={platform.id} className="space-y-1">
                    {/* Platform Header */}
                    <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 group">
                      <div className="flex items-center gap-1.5">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{platform.name}</span>
                        {platformUnread > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                            {platformUnread}
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => handleOpenAddModal(platform.id)}
                        className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-studio-emerald hover:bg-studio-emerald/10 transition-opacity"
                        title={`Add ${platform.name} Account`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Account Items under this Platform */}
                    <div className="space-y-1 pl-1">
                      {accounts.map((account) => {
                        const isActive = activeSocialAccountId === account.id;
                        const isEditing = editingAccountId === account.id;

                        if (isEditing) {
                          return (
                            <div
                              key={account.id}
                              className="flex items-center gap-1.5 px-2 py-1.5 bg-white dark:bg-studio-dark rounded-xl border border-studio-emerald shadow-sm"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                value={editingAccountName}
                                onChange={(e) => setEditingAccountName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveRename(account.id);
                                  if (e.key === 'Escape') setEditingAccountId(null);
                                }}
                                className="flex-1 min-w-0 bg-transparent text-xs text-slate-800 dark:text-slate-100 font-medium focus:outline-none px-1"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveRename(account.id)}
                                className="p-1 rounded text-studio-emerald hover:bg-studio-emerald/10"
                                title="Save name"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingAccountId(null)}
                                className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                title="Cancel"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={account.id}
                            onClick={() => onSelectSocialAccount(account.id)}
                            className={`group relative flex items-center justify-between px-2.5 py-1.5 rounded-xl cursor-pointer text-xs font-medium transition-all ${
                              isActive
                                ? 'bg-studio-emerald text-white shadow-sm font-semibold'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-studio-slateDark/80'
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate min-w-0 flex-1 mr-1">
                              <div
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  isActive
                                    ? 'bg-emerald-300 ring-2 ring-white shadow-sm'
                                    : account.unreadCount > 0
                                    ? 'bg-rose-500 animate-pulse'
                                    : 'bg-emerald-500'
                                }`}
                              />
                              <span className="truncate">{account.name}</span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {account.unreadCount > 0 && (
                                <span
                                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                                    isActive
                                      ? 'bg-white text-studio-emerald'
                                      : 'bg-rose-500 text-white animate-pulse'
                                  }`}
                                >
                                  {account.unreadCount}
                                </span>
                              )}

                              {/* Favorite (★) toggle */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateSocialAccount(account.id, { isFavorite: !account.isFavorite });
                                }}
                                className={`p-1 rounded transition-all ${
                                  account.isFavorite
                                    ? 'text-amber-400 hover:text-amber-300'
                                    : 'opacity-0 group-hover:opacity-100 text-slate-400 hover:text-amber-400'
                                } ${isActive && account.isFavorite ? 'text-amber-200' : ''}`}
                                title={account.isFavorite ? 'Starred Favorite (Click to unpin)' : 'Star as Favorite (★)'}
                              >
                                <Star className={`w-3.5 h-3.5 ${account.isFavorite ? 'fill-current' : ''}`} />
                              </button>

                              {/* Rename (✏️) button */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingAccountId(account.id);
                                  setEditingAccountName(account.name);
                                }}
                                className={`opacity-0 group-hover:opacity-100 p-1 rounded transition-opacity ${
                                  isActive
                                    ? 'hover:bg-white/20 text-white/80 hover:text-white'
                                    : 'hover:bg-studio-emerald/10 text-slate-400 hover:text-studio-emerald'
                                }`}
                                title="Rename Account (✏️)"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>

                              {/* Delete (🗑️) button */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (confirm(`Remove account "${account.name}"?`)) {
                                    onDeleteSocialAccount(account.id);
                                  }
                                }}
                                className={`opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-500 transition-opacity ${
                                  isActive ? 'hover:bg-white/20 text-white/80 hover:text-white' : ''
                                }`}
                                title="Remove Account (🗑️)"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {/* Always show + Add [Platform] account button */}
                      <button
                        onClick={() => handleOpenAddModal(platform.id)}
                        className="w-full text-left px-2.5 py-1 rounded-lg text-[11px] text-slate-400 hover:text-studio-emerald hover:bg-studio-emerald/5 flex items-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>+ Add {platform.name} account</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Add Account Big Button */}
              <button
                onClick={() => handleOpenAddModal()}
                className="w-full mt-2 py-2 px-3 rounded-xl border border-dashed border-slate-300 dark:border-studio-borderDark hover:border-studio-emerald dark:hover:border-studio-emerald text-slate-500 dark:text-slate-400 hover:text-studio-emerald flex items-center justify-center gap-1.5 text-xs font-semibold transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>+ Add account</span>
              </button>
            </div>
          ) : (
            // COLLAPSED VIEW: Clean Icon Rail with Live Badges
            <div className="flex flex-col items-center gap-2">
              {platformsConfig.map((platform) => {
                const Icon = platform.icon;
                const accounts = socialAccounts.filter((a) => a.platformId === platform.id);
                const isAnyActive = accounts.some((a) => a.id === activeSocialAccountId);
                const platformUnread = accounts.reduce((acc, a) => acc + (a.unreadCount || 0), 0);

                return (
                  <button
                    key={platform.id}
                    onClick={() => {
                      if (accounts.length > 0) {
                        const target = accounts.find((a) => a.id === activeSocialAccountId) || accounts[0];
                        onSelectSocialAccount(target.id);
                      } else {
                        handleOpenAddModal(platform.id);
                      }
                    }}
                    className={`group relative w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
                      isAnyActive
                        ? 'bg-white dark:bg-studio-cardDark shadow-md ring-2 ring-studio-emerald scale-105'
                        : 'hover:bg-slate-200 dark:hover:bg-studio-slateDark'
                    }`}
                    title={`${platform.name} (${accounts.length} account${accounts.length === 1 ? '' : 's'})`}
                  >
                    <Icon className="w-6 h-6 transition-transform group-hover:scale-110 drop-shadow-sm" />

                    {/* Live Unread Badge */}
                    {platformUnread > 0 && (
                      <span className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold shadow-md animate-pulse">
                        {platformUnread}
                      </span>
                    )}

                    {/* Tooltip on Hover */}
                    <div className="absolute left-14 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-medium whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity shadow-lg z-50">
                      {platform.name} {accounts.length > 1 ? `(${accounts.length} numbers)` : ''}
                    </div>
                  </button>
                );
              })}

              {/* Add Account Icon Button */}
              <button
                onClick={() => handleOpenAddModal()}
                className="w-10 h-10 rounded-2xl border border-dashed border-slate-300 dark:border-studio-borderDark hover:border-studio-emerald text-slate-400 hover:text-studio-emerald flex items-center justify-center transition-colors"
                title="Add New Social / WhatsApp Account"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Bottom Hub Actions: PDF Suite, Open-Source Hub, Voice Dictation, Settings */}
        <div className="flex flex-col gap-1.5 p-2 border-t border-slate-200 dark:border-studio-borderDark">
          {/* Offline PDF Suite */}
          <button
            onClick={onOpenPdfSuite}
            className={`group relative flex items-center gap-2.5 px-2.5 py-2 rounded-xl transition-all ${
              activeAppId === 'pdf-suite'
                ? 'bg-studio-emerald text-white shadow-md'
                : 'hover:bg-slate-200 dark:hover:bg-studio-slateDark text-slate-700 dark:text-slate-300'
            }`}
            title="Offline PDF Suite"
          >
            <PdfSuiteIcon className="w-5 h-5 shrink-0" />
            {isExpanded && <span className="text-xs font-semibold truncate">PDF Suite</span>}
          </button>

          {/* Open-Source Hub */}
          <button
            onClick={onOpenOpenSourceHub}
            className={`group relative flex items-center gap-2.5 px-2.5 py-2 rounded-xl transition-all ${
              activeAppId === 'opensource-hub'
                ? 'bg-studio-emerald text-white shadow-md'
                : 'hover:bg-slate-200 dark:hover:bg-studio-slateDark text-slate-700 dark:text-slate-300'
            }`}
            title="Open-Source Studio Hub"
          >
            <OpenSourceHubIcon className="w-5 h-5 shrink-0" />
            {isExpanded && <span className="text-xs font-semibold truncate">Open-Source Hub</span>}
          </button>

          {/* Local Voice Dictation */}
          <button
            onClick={onOpenDictation}
            className={`group relative flex items-center gap-2.5 px-2.5 py-2 rounded-xl transition-all ${
              activeAppId === 'dictation'
                ? 'bg-studio-emerald text-white shadow-md'
                : 'hover:bg-slate-200 dark:hover:bg-studio-slateDark text-slate-700 dark:text-slate-300'
            }`}
            title="Voice Dictation Scratchpad"
          >
            <OpenWhisprIcon className="w-5 h-5 shrink-0" />
            {isExpanded && <span className="text-xs font-semibold truncate">Voice Dictation</span>}
          </button>

          {/* Always-Visible Lock Studio Button */}
          <button
            onClick={onLockApp}
            className={`group relative flex items-center ${
              isExpanded ? 'gap-2.5 px-2.5 py-2' : 'justify-center p-2'
            } rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 dark:text-rose-400 font-semibold transition-all border border-rose-500/20 dark:border-rose-500/30 text-xs shadow-sm hover:scale-[1.01] active:scale-[0.99]`}
            title="Lock Studio OS (Touch ID / PIN, Cmd+L)"
          >
            <Lock className="w-5 h-5 shrink-0 text-rose-500" />
            {isExpanded && <span className="truncate">Lock Studio</span>}
          </button>

          {/* Settings */}
          <button
            onClick={onOpenSettings}
            className="group relative flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-200 dark:hover:bg-studio-slateDark text-slate-500 hover:text-slate-900 dark:hover:text-white transition-all"
            title="Settings & Partitions"
          >
            <Settings className="w-5 h-5 shrink-0 group-hover:rotate-45 transition-transform" />
            {isExpanded && <span className="text-xs font-semibold truncate">Studio Settings</span>}
          </button>
        </div>
      </aside>

      {/* Add Account Modal */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={handleCloseAddModal}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark shadow-2xl p-6 text-slate-800 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-studio-borderDark">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-studio-emerald" />
                <h3 className="text-base font-bold">Add Platform Account</h3>
              </div>
              <button
                onClick={handleCloseAddModal}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateAccount} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Select Platform
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {platformsConfig.map((p) => {
                    const Icon = p.icon;
                    const isSelected = selectedPlatform === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPlatform(p.id)}
                        className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all ${
                          isSelected
                            ? 'bg-studio-emerald/10 border-studio-emerald ring-2 ring-studio-emerald'
                            : 'border-slate-200 dark:border-studio-borderDark hover:bg-slate-50 dark:hover:bg-studio-dark'
                        }`}
                      >
                        <Icon className="w-6 h-6" />
                        <span className="text-[11px] font-medium truncate w-full text-center">
                          {p.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Account Name / Number Label
                </label>
                <input
                  type="text"
                  required
                  value={newAccountName}
                  onChange={(e) => setNewAccountName(e.target.value)}
                  placeholder={
                    platformsConfig.find((p) => p.id === selectedPlatform)?.placeholder ||
                    'e.g. Work Account, 0257040067...'
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-studio-emerald"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Custom URL (Optional)
                </label>
                <input
                  type="text"
                  value={customAccountUrl}
                  onChange={(e) => setCustomAccountUrl(e.target.value)}
                  placeholder={
                    platformsConfig.find((p) => p.id === selectedPlatform)?.defaultUrl ||
                    'https://web.whatsapp.com'
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-studio-emerald"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Each account runs in its own isolated persistent partition (`persist:social-&lt;id&gt;`) with 0 reload switching.
                </p>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCloseAddModal}
                  className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-studio-borderDark text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-studio-slateDark"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newAccountName.trim()}
                  className="flex-1 py-2 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover text-white text-xs font-semibold shadow-md disabled:opacity-50"
                >
                  Create & Mount Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
