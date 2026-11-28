import React, { useState, useRef, useEffect } from 'react';
import {
  User,
  Plus,
  ShieldCheck,
  Camera,
  ExternalLink,
  Check,
  Trash2,
  Lock,
  Layers,
  Sparkles,
  Pencil,
  X,
  RotateCw,
  Globe,
} from 'lucide-react';
import { Profile } from '../types';

interface ProfileSwitcherProps {
  profiles: Profile[];
  activeProfile: Profile;
  heroPortrait?: string;
  onSelectProfile: (profile: Profile) => void;
  onAddProfile: (name: string, email: string, color?: string) => Promise<void>;
  onUpdateProfile?: (id: string, updates: Partial<Profile>) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onSignInGmail?: (profile: Profile) => void;
  onOpenAvatarModal: (profileId: string) => void;
  onPickAvatar?: (targetId: string) => void;
  onAvatarSaved?: (dataUrl: string, targetId: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const ProfileSwitcher: React.FC<ProfileSwitcherProps> = ({
  profiles,
  activeProfile,
  heroPortrait,
  onSelectProfile,
  onAddProfile,
  onUpdateProfile,
  onDeleteProfile,
  onSignInGmail,
  onOpenAvatarModal,
  onPickAvatar,
  onAvatarSaved,
  isOpen,
  onClose,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newColor, setNewColor] = useState('#10b981');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [uploadTargetId, setUploadTargetId] = useState<string>('hero-portrait');
  const [syncingProfileId, setSyncingProfileId] = useState<string | null>(null);
  const [syncedProfileId, setSyncedProfileId] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [detectedChromeProfiles, setDetectedChromeProfiles] = useState<
    Array<{ folder: string; name: string; email: string; displayName: string }>
  >(() => [
    { folder: 'Default', name: 'Default', email: '', displayName: 'Default' },
    { folder: 'Profile 19', name: 'Boatengkojoalfred', email: 'boatengkojoalfred@gmail.com', displayName: 'Profile 19' },
    { folder: 'Profile 21', name: 'Faith Hospital', email: '', displayName: 'Profile 21' },
  ]);

  const [selectedChromeFolders, setSelectedChromeFolders] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    try {
      for (const p of profiles) {
        const stored = localStorage.getItem(`akb_chrome_folder_${p.id}`);
        if (stored) {
          initial[p.id] = stored;
        }
      }
    } catch {}
    return initial;
  });

  useEffect(() => {
    let isMounted = true;
    if (window.akbStudio?.detectChromeProfiles) {
      window.akbStudio
        .detectChromeProfiles()
        .then((profs) => {
          if (isMounted && Array.isArray(profs) && profs.length > 0) {
            setDetectedChromeProfiles(profs);
          }
        })
        .catch(console.warn);
    }
    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  const getTargetChromeFolder = (p: Profile): string => {
    if (selectedChromeFolders[p.id]) {
      return selectedChromeFolders[p.id];
    }
    try {
      const stored = localStorage.getItem(`akb_chrome_folder_${p.id}`);
      if (stored) return stored;
    } catch {}

    const norm = (p.id + ' ' + p.name + ' ' + (p.email || '')).toLowerCase();

    // Smart auto-match against detected Chrome profiles
    for (const cp of detectedChromeProfiles) {
      const cpEmail = (cp.email || '').toLowerCase();
      const cpName = (cp.name || '').toLowerCase();
      if (cpEmail && norm.includes(cpEmail.split('@')[0])) {
        return cp.folder;
      }
      if (cpName && cpName.length > 3 && (norm.includes(cpName) || cpName.includes(p.name.toLowerCase()))) {
        return cp.folder;
      }
    }

    if (norm.includes('boateng') || norm.includes('alfred')) {
      const p19 = detectedChromeProfiles.find((cp) => cp.folder === 'Profile 19');
      if (p19) return 'Profile 19';
    }
    if (norm.includes('faith') || norm.includes('hospital')) {
      const p21 = detectedChromeProfiles.find((cp) => cp.folder === 'Profile 21');
      if (p21) return 'Profile 21';
    }
    if (detectedChromeProfiles.length > 0) {
      return detectedChromeProfiles[0].folder;
    }
    return 'Default';
  };

  const handleSelectChromeFolder = (profileId: string, folder: string) => {
    setSelectedChromeFolders((prev) => ({ ...prev, [profileId]: folder }));
    try {
      localStorage.setItem(`akb_chrome_folder_${profileId}`, folder);
    } catch {}
  };

  const handleSyncFromChrome = async (p: Profile, targetFolder?: string) => {
    setSyncingProfileId(p.id);
    const folder = targetFolder || getTargetChromeFolder(p);
    setSyncStatus({
      type: 'info',
      message: `Syncing session from ${folder}...`,
    });

    try {
      if (detectedChromeProfiles.length === 0) {
        setSyncStatus({
          type: 'error',
          message: 'No Chrome or Edge browser profiles found on this machine.',
        });
        return;
      }

      if (window.akbStudio?.syncChromeSession) {
        const res = await window.akbStudio.syncChromeSession(p.id, folder);
        if (res?.success && (res.count ?? 0) > 0) {
          if (onUpdateProfile) {
            await onUpdateProfile(p.id, { isSignedIn: true });
          }
          setSyncedProfileId(p.id);
          setTimeout(() => setSyncedProfileId(null), 3500);
          const profLabel = res.chromeProfile?.displayName || res.chromeProfile?.name || folder;
          setSyncStatus({
            type: 'success',
            message: `Synced ${res.count} session cookies from ${profLabel} — opening Gmail...`,
          });
          if (p.id === activeProfile.id && onSignInGmail) {
            onSignInGmail(p);
          }
        } else {
          const profLabel = res?.chromeProfile?.displayName || res?.chromeProfile?.name || folder;
          const errMsg =
            res?.message ||
            `No active session cookies found in ${profLabel}. Please log into Google in your browser first.`;
          setSyncStatus({
            type: 'error',
            message: errMsg,
          });
        }
      } else {
        setSyncStatus({
          type: 'error',
          message: 'Browser session sync is not available in this environment.',
        });
      }
    } catch (err: any) {
      console.error('Error syncing Chrome session:', err);
      setSyncStatus({
        type: 'error',
        message: err?.message || 'Failed to sync session from browser profile.',
      });
    } finally {
      setSyncingProfileId(null);
    }
  };

  const currentAvatar = activeProfile.avatarUrl || heroPortrait;

  const handleUploadClick = async (targetId: string) => {
    setUploadTargetId(targetId);
    // Non-blocking trigger: Try native dialog if in Electron, or directly fire HTML file picker
    if (window.akbStudio && typeof window.akbStudio.pickAvatarDialog === 'function') {
      try {
        const dataUrl = await window.akbStudio.pickAvatarDialog(targetId);
        if (dataUrl) {
          if (onAvatarSaved) {
            onAvatarSaved(dataUrl, targetId);
          } else if (onPickAvatar) {
            onPickAvatar(targetId);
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
        const saved = await window.akbStudio.saveAvatar(uploadTargetId, dataUrl, file.type || 'image/png');
        if (onAvatarSaved) {
          onAvatarSaved(saved, uploadTargetId);
        } else if (onPickAvatar) {
          onPickAvatar(uploadTargetId);
        }
      } else {
        if (onAvatarSaved) {
          onAvatarSaved(dataUrl, uploadTargetId);
        } else if (onPickAvatar) {
          onPickAvatar(uploadTargetId);
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  if (!isOpen) return null;

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await onAddProfile(newName.trim(), newEmail.trim(), newColor);
    setNewName('');
    setNewEmail('');
    setIsAdding(false);
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end pt-14 pr-4 bg-black/20 backdrop-blur-[2px]" onClick={onClose}>
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        className="hidden"
        style={{ display: 'none' }}
        onChange={handleDirectFileInput}
      />
      <div
        className="w-96 rounded-2xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark shadow-2xl p-5 text-slate-800 dark:text-slate-100 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Active Profile Card */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-studio-emerald/20 via-studio-cardLight dark:via-studio-slateDark to-studio-emerald/10 p-5 border border-studio-emerald/30">
          <div className="flex items-center gap-4">
            <div
              className="relative group cursor-pointer shrink-0"
              onClick={() => handleUploadClick(activeProfile.id)}
              title="Click to upload custom photo"
            >
              {currentAvatar ? (
                <img
                  src={currentAvatar}
                  alt={activeProfile.name}
                  className="w-16 h-16 rounded-full object-cover ring-2 ring-studio-emerald shadow-md transition-transform group-hover:scale-105"
                />
              ) : (
                <div
                  className="w-16 h-16 rounded-full flex items-center justify-center text-xl font-bold text-white shadow-md ring-2 ring-studio-emerald transition-transform group-hover:scale-105"
                  style={{ backgroundColor: activeProfile.color || '#10b981' }}
                >
                  {getInitials(activeProfile.name)}
                </div>
              )}
              {/* Clear Camera Badge on Avatar Box */}
              <div className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-studio-emerald text-white shadow-md ring-2 ring-white dark:ring-studio-cardDark group-hover:scale-110 transition-transform">
                <Camera className="w-3.5 h-3.5" />
              </div>
              <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera className="w-5 h-5 text-white drop-shadow" />
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-studio-emerald uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Active Profile</span>
              </div>
              <h4 className="text-base font-bold text-slate-900 dark:text-white truncate">
                {activeProfile.name}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {activeProfile.email || 'Isolated Google Profile'}
              </p>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-emerald-500/20 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1 font-mono text-[10px] text-studio-emerald">
              <Lock className="w-3 h-3" />
              persist:profile-{activeProfile.id}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleUploadClick('hero-portrait')}
                className="hover:text-studio-emerald text-[11px] text-slate-400 transition-colors"
                title="Change Home Dashboard & Lock Screen portrait"
              >
                Hero Photo
              </button>
              <button
                onClick={() => handleUploadClick(activeProfile.id)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-studio-emerald/20 hover:bg-studio-emerald text-studio-emerald hover:text-white text-xs font-semibold transition-all border border-studio-emerald/30 shadow-sm cursor-pointer"
                title="Upload Photo for this profile"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Upload Photo</span>
              </button>
            </div>
          </div>

          {/* 1-Click Sync Google Session from Chrome for Active Profile */}
          <div className="mt-3 pt-2.5 border-t border-emerald-500/20 flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSyncFromChrome(activeProfile, getTargetChromeFolder(activeProfile))}
              disabled={syncingProfileId === activeProfile.id}
              className="flex-1 px-3 py-1.5 rounded-xl bg-studio-emerald text-white hover:bg-studio-emeraldHover font-semibold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all min-w-0"
              title={`Sync Google, YouTube & Canva login from Chrome ${getTargetChromeFolder(activeProfile)}`}
            >
              <RotateCw className={`w-3.5 h-3.5 shrink-0 ${syncingProfileId === activeProfile.id ? 'animate-spin' : ''}`} />
              <span className="truncate">
                {syncingProfileId === activeProfile.id
                  ? 'Syncing Session...'
                  : syncedProfileId === activeProfile.id
                  ? 'Session Synced!'
                  : 'Sync Login'}
              </span>
            </button>
            <select
              value={getTargetChromeFolder(activeProfile)}
              onChange={(e) => handleSelectChromeFolder(activeProfile.id, e.target.value)}
              className="px-2 py-1.5 rounded-xl text-xs font-medium bg-white/90 dark:bg-studio-dark/90 border border-emerald-500/30 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-studio-emerald max-w-[130px] truncate cursor-pointer shadow-sm"
              title="Pick Chrome or Edge profile to sync session from"
            >
              {detectedChromeProfiles.map((cp) => (
                <option key={cp.folder} value={cp.folder} className="bg-white dark:bg-studio-cardDark text-slate-800 dark:text-slate-100">
                  {cp.displayName || (cp.name && cp.name !== cp.folder ? `${cp.name} (${cp.folder})` : cp.folder)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                if (window.akbStudio?.openInSystemChrome) {
                  window.akbStudio.openInSystemChrome('https://accounts.google.com/ServiceLogin?continue=https://mail.google.com');
                }
              }}
              className="p-1.5 rounded-xl bg-white/20 dark:bg-black/30 hover:bg-white/30 text-slate-700 dark:text-slate-200 border border-slate-200/50 dark:border-white/10 transition-colors shrink-0"
              title="Open Google Login in System Chrome (Passkey / Phone Prompt Ready)"
            >
              <Globe className="w-4 h-4" />
            </button>
          </div>

          {/* Inline Status Message */}
          {syncStatus && (
            <div
              className={`mt-2.5 px-3 py-1.5 rounded-xl text-[11px] leading-tight flex items-start gap-1.5 border animate-in fade-in duration-150 ${
                syncStatus.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                  : syncStatus.type === 'error'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
                  : 'bg-slate-100 dark:bg-studio-dark/80 border-slate-200 dark:border-studio-borderDark text-slate-600 dark:text-slate-300'
              }`}
            >
              {syncStatus.type === 'success' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              ) : syncStatus.type === 'error' ? (
                <X className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
              ) : (
                <RotateCw className="w-3.5 h-3.5 text-studio-emerald animate-spin shrink-0 mt-0.5" />
              )}
              <span className="flex-1 break-words">{syncStatus.message}</span>
            </div>
          )}
        </div>

        {/* Profiles List */}
        <div className="mt-4">
          <div className="flex items-center justify-between px-1 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Switch Profiles ({profiles.length})
            </span>
            <button
              onClick={() => setIsAdding(!isAdding)}
              className="flex items-center gap-1 text-xs font-medium text-studio-emerald hover:text-studio-emeraldHover transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Profile</span>
            </button>
          </div>

          {/* Add Profile Inline Form */}
          {isAdding && (
            <form onSubmit={handleCreateProfile} className="mb-3 p-3 rounded-xl bg-slate-50 dark:bg-studio-dark/80 border border-slate-200 dark:border-studio-borderDark">
              <h5 className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">New Chrome Profile</h5>
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Profile Name (e.g. Creative Brand)"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark focus:outline-none focus:ring-1 focus:ring-studio-emerald"
                  required
                />
                <input
                  type="email"
                  placeholder="Gmail address (optional)"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark focus:outline-none focus:ring-1 focus:ring-studio-emerald"
                />
                <div className="flex items-center justify-between pt-1">
                  <div className="flex gap-1.5">
                    {['#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#06b6d4'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewColor(c)}
                        className={`w-5 h-5 rounded-full transition-transform ${newColor === c ? 'scale-125 ring-2 ring-white' : 'hover:scale-110'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setIsAdding(false)}
                      className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1 text-xs font-medium bg-studio-emerald text-white rounded-lg hover:bg-studio-emeraldHover shadow-sm"
                    >
                      Create
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}

          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
            {profiles.map((profile) => {
              const isActive = profile.id === activeProfile.id;
              const isEditingThis = editingId === profile.id;
              const isSignedIn = profile.isSignedIn ?? (profile.id === 'boatengkojoalfred');

              if (isEditingThis) {
                return (
                  <div
                    key={profile.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-studio-dark border border-studio-emerald/50 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-studio-emerald">
                      <span>Edit Profile</span>
                      <button
                        onClick={() => setEditingId(null)}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Profile name"
                      className="w-full px-2 py-1 text-xs rounded-lg bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark focus:outline-none focus:ring-1 focus:ring-studio-emerald"
                      autoFocus
                    />
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      placeholder="Gmail address"
                      className="w-full px-2 py-1 text-xs rounded-lg bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark focus:outline-none focus:ring-1 focus:ring-studio-emerald"
                    />
                    <div className="flex justify-end gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (onUpdateProfile && editName.trim()) {
                            await onUpdateProfile(profile.id, {
                              name: editName.trim(),
                              email: editEmail.trim(),
                            });
                          }
                          setEditingId(null);
                        }}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-studio-emerald text-white rounded-lg hover:bg-studio-emeraldHover"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={profile.id}
                  onClick={() => {
                    onSelectProfile(profile);
                    onClose();
                  }}
                  className={`group flex flex-col p-2.5 rounded-xl cursor-pointer transition-all border ${
                    isActive
                      ? 'bg-studio-emerald/10 border-studio-emerald/50 text-studio-emerald'
                      : 'hover:bg-slate-100 dark:hover:bg-studio-slateDark border-slate-200/60 dark:border-studio-borderDark/60 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      {profile.avatarUrl ? (
                        <img
                          src={profile.avatarUrl}
                          alt={profile.name}
                          className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-200 dark:ring-studio-borderDark shrink-0"
                        />
                      ) : (
                        <div
                          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold text-white shadow-sm shrink-0"
                          style={{ backgroundColor: profile.color || '#10b981' }}
                        >
                          {getInitials(profile.name)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate group-hover:text-slate-900 dark:group-hover:text-white">
                          {profile.name}
                        </p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                          {profile.email || 'Isolated Google Profile'}
                        </p>
                      </div>
                    </div>

                    {/* Actions: Edit & Delete buttons */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingId(profile.id);
                          setEditName(profile.name);
                          setEditEmail(profile.email || '');
                        }}
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-studio-slateDark text-slate-400 hover:text-studio-emerald transition-colors"
                        title="Edit profile"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      {profiles.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm(`Delete profile "${profile.name}"?`)) {
                              onDeleteProfile(profile.id);
                            }
                          }}
                          className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-500 transition-colors"
                          title="Delete profile"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {isActive && (
                        <span className="p-0.5 rounded-full bg-studio-emerald text-white ml-1">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Badges & 1-Click Chrome Session Sync row */}
                  <div className="mt-2 pt-1.5 border-t border-slate-200/50 dark:border-studio-borderDark/50 flex items-center justify-between text-[10px] gap-1.5">
                    <span className="font-mono text-slate-400 truncate max-w-[65px]" title={`persist:profile-${profile.id}`}>
                      persist:profile-{profile.id}
                    </span>

                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {(() => {
                        const targetFolder = getTargetChromeFolder(profile);
                        const isThisSyncing = syncingProfileId === profile.id;
                        const isThisSynced = syncedProfileId === profile.id;
                        return (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSyncFromChrome(profile, targetFolder);
                              }}
                              disabled={isThisSyncing}
                              className={`px-2 py-0.5 rounded-md font-semibold flex items-center gap-1 transition-all ${
                                isThisSynced
                                  ? 'bg-emerald-500/20 text-studio-emerald border border-emerald-500/40'
                                  : 'bg-studio-emerald/15 hover:bg-studio-emerald/25 text-studio-emerald border border-studio-emerald/30'
                              }`}
                              title={`Sync Google & YouTube session from ${targetFolder}`}
                            >
                              <RotateCw className={`w-2.5 h-2.5 ${isThisSyncing ? 'animate-spin' : ''}`} />
                              <span>
                                {isThisSyncing ? 'Syncing...' : isThisSynced ? 'Synced!' : 'Sync Login'}
                              </span>
                            </button>
                            <select
                              value={targetFolder}
                              onChange={(e) => {
                                e.stopPropagation();
                                handleSelectChromeFolder(profile.id, e.target.value);
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className="text-[10px] py-0.5 px-1 rounded-md bg-white dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-studio-emerald max-w-[100px] truncate cursor-pointer shadow-sm"
                              title="Pick Chrome or Edge profile to sync from"
                            >
                              {detectedChromeProfiles.map((cp) => (
                                <option key={cp.folder} value={cp.folder} className="bg-white dark:bg-studio-cardDark text-slate-800 dark:text-slate-100">
                                  {cp.displayName || (cp.name && cp.name !== cp.folder ? `${cp.name} (${cp.folder})` : cp.folder)}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })()}

                      {isSignedIn ? (
                        <span className="px-1.5 py-0.5 rounded-full font-bold bg-emerald-500/15 text-studio-emerald border border-emerald-500/30">
                          Signed In
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onSignInGmail) {
                              onSignInGmail(profile);
                            } else {
                              onSelectProfile(profile);
                              onClose();
                            }
                          }}
                          className="px-1.5 py-0.5 rounded-full font-medium bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 border border-amber-500/30 transition-colors"
                          title="Open Gmail tab"
                        >
                          Sign In Once
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-studio-borderDark flex items-center justify-between text-xs text-slate-400">
          <span className="flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-studio-emerald" />
            Isolated Electron Sessions
          </span>
          <span className="text-[10px] font-mono bg-slate-100 dark:bg-studio-dark px-2 py-0.5 rounded-md">
            Zero Logouts
          </span>
        </div>
      </div>
    </div>
  );
};
