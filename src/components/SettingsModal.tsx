import React, { useState, useEffect } from 'react';
import {
  X,
  Settings,
  Shield,
  KeyRound,
  Boxes,
  Folder,
  Check,
  Fingerprint,
  RotateCcw,
  AlertCircle,
  Download,
  Copy,
  Trash2,
  FileSpreadsheet,
  Bookmark as BookmarkIcon,
  Eye,
  EyeOff,
  FolderDown,
} from 'lucide-react';
import { ChromeIcon as Chrome } from './ChromeIcon';
import { AppSettings, DetectedBrowserProfile, VaultCredential } from '../types';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (updates: Partial<AppSettings>) => void;
  activeProfileId?: string;
  onBookmarksImported?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
  activeProfileId = 'boatengkojoalfred',
  onBookmarksImported,
}) => {
  const [pinCode, setPinCode] = useState(settings.pinCode || '1234');
  const [confirmPinCode, setConfirmPinCode] = useState(settings.pinCode || '1234');
  const [pinFeedback, setPinFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [endpoints, setEndpoints] = useState(settings.openSourceEndpoints);
  const [saved, setSaved] = useState(false);

  // Browser Importer & Vault State
  const [detectedProfiles, setDetectedProfiles] = useState<DetectedBrowserProfile[]>([]);
  const [vaultCredentials, setVaultCredentials] = useState<VaultCredential[]>([]);
  const [importerFeedback, setImporterFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isOpen || !window.akbStudio) return;

    if (window.akbStudio.detectBrowserProfiles) {
      window.akbStudio.detectBrowserProfiles().then((list) => {
        setDetectedProfiles(list || []);
      });
    }

    if (window.akbStudio.getVaultCredentials) {
      window.akbStudio.getVaultCredentials().then((creds) => {
        setVaultCredentials(creds || []);
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = () => {
    // Validate PIN
    if (pinCode.length !== 4 || !/^\d{4}$/.test(pinCode)) {
      setPinFeedback({ type: 'error', message: 'PIN must be exactly 4 digits (0-9).' });
      return;
    }
    if (pinCode !== confirmPinCode) {
      setPinFeedback({ type: 'error', message: 'PINs do not match. Please verify confirmation.' });
      return;
    }

    onSaveSettings({
      pinCode,
      openSourceEndpoints: endpoints,
    });
    setPinFeedback({ type: 'success', message: 'PIN updated and permanently saved in settings.json!' });
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 900);
  };

  const handleEndpointChange = (key: keyof typeof endpoints, value: string) => {
    setEndpoints((prev) => ({ ...prev, [key]: value }));
  };

  const handleImportBrowserBookmarks = async (profile: DetectedBrowserProfile) => {
    if (!window.akbStudio?.importBrowserBookmarks) return;
    try {
      const imported = await window.akbStudio.importBrowserBookmarks(profile.bookmarksPath, activeProfileId);
      setImporterFeedback({
        type: 'success',
        message: `Successfully imported ${imported.length} bookmarks from ${profile.displayName} into active profile!`,
      });
      if (onBookmarksImported) onBookmarksImported();
    } catch (e: any) {
      setImporterFeedback({
        type: 'error',
        message: e?.message || 'Error importing browser bookmarks',
      });
    }
  };

  const handleImportBookmarksDialog = async () => {
    if (!window.akbStudio?.importBookmarksDialog) return;
    try {
      const imported = await window.akbStudio.importBookmarksDialog(activeProfileId);
      if (imported.length > 0) {
        setImporterFeedback({
          type: 'success',
          message: `Successfully imported ${imported.length} bookmarks from selected file!`,
        });
        if (onBookmarksImported) onBookmarksImported();
      }
    } catch (e: any) {
      setImporterFeedback({
        type: 'error',
        message: e?.message || 'Failed to import bookmarks file',
      });
    }
  };

  const handleImportPasswordsDialog = async () => {
    if (!window.akbStudio?.importPasswordsDialog) return;
    try {
      const creds = await window.akbStudio.importPasswordsDialog();
      if (creds && creds.length > 0) {
        setVaultCredentials(creds);
        setImporterFeedback({
          type: 'success',
          message: `Successfully imported ${creds.length} account credentials into Profile Vault!`,
        });
      }
    } catch (e: any) {
      setImporterFeedback({
        type: 'error',
        message: e?.message || 'Failed to import passwords CSV',
      });
    }
  };

  const handleDeleteCredential = async (id: string) => {
    if (!window.akbStudio?.deleteVaultCredential) return;
    const ok = await window.akbStudio.deleteVaultCredential(id);
    if (ok) {
      setVaultCredentials((prev) => prev.filter((c) => c.id !== id));
    }
  };

  const handleCopyText = (text: string, key: string) => {
    if (!text) return;
    try {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
      <div className="relative w-full max-w-2xl rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark shadow-2xl p-6 text-slate-800 dark:text-slate-100 max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-studio-borderDark shrink-0">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-studio-emerald" />
            <h3 className="text-lg font-bold">Studio OS Settings</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto py-4 space-y-6 pr-1">
          {/* Security & PIN */}
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
              <Shield className="w-3.5 h-3.5 text-studio-emerald" />
              <span>Security, Touch ID & Custom PIN</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-studio-dark/60 border border-slate-200 dark:border-studio-borderDark/40 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-studio-emerald" />
                    Custom 4-Digit Lock PIN
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Used to unlock Studio OS alongside native MacBook Touch ID fingerprint (or Windows PIN).
                  </p>
                </div>
              </div>

              {/* Set & Confirm PIN Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    New 4-Digit PIN
                  </label>
                  <input
                    type="password"
                    maxLength={4}
                    value={pinCode}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setPinCode(val);
                      setPinFeedback(null);
                    }}
                    placeholder="e.g. 1234"
                    className="w-full px-3 py-2 text-center text-sm font-mono tracking-widest rounded-xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark focus:outline-none focus:ring-2 focus:ring-studio-emerald"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Confirm 4-Digit PIN
                  </label>
                  <input
                    type="password"
                    maxLength={4}
                    value={confirmPinCode}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setConfirmPinCode(val);
                      setPinFeedback(null);
                    }}
                    placeholder="e.g. 1234"
                    className="w-full px-3 py-2 text-center text-sm font-mono tracking-widest rounded-xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark focus:outline-none focus:ring-2 focus:ring-studio-emerald"
                  />
                </div>
              </div>

              {pinFeedback && (
                <div
                  className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-xl ${
                    pinFeedback.type === 'success'
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                  }`}
                >
                  {pinFeedback.type === 'success' ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{pinFeedback.message}</span>
                </div>
              )}
            </div>
          </div>

          {/* Import Browser Data & Profile Vault */}
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
              <Chrome className="w-3.5 h-3.5 text-blue-500" />
              <span>Import Browser Data & Profile Vault</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-studio-dark/60 border border-slate-200 dark:border-studio-borderDark/40 space-y-4">
              <div>
                <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <BookmarkIcon className="w-4 h-4 text-studio-emerald" />
                  Detected Chrome / Brave / Edge Profiles (macOS & Windows)
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Automatically detects installed local browser profiles. Click to import bookmarks directly into the active Studio OS profile Bookmarks Bar.
                </p>
              </div>

              {/* Detected Browser Profiles List */}
              <div className="space-y-2 max-h-48 overflow-y-auto no-scrollbar pr-1">
                {detectedProfiles.length > 0 ? (
                  detectedProfiles.map((p, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark/60 shadow-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-500">
                          <Chrome className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                            {p.displayName}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate flex items-center gap-1.5">
                            <span>{p.browser} ({p.profileFolder})</span>
                            <span>•</span>
                            <span className="font-semibold text-studio-emerald">{p.bookmarkCount} bookmarks</span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => handleImportBrowserBookmarks(p)}
                        className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-studio-emerald hover:bg-studio-emeraldHover text-white shadow-sm transition-all shrink-0 ml-2"
                      >
                        <FolderDown className="w-3.5 h-3.5" />
                        <span>Import</span>
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="p-3 text-center text-xs text-slate-400">
                    Scanning for installed Chrome / Brave / Edge profiles...
                  </div>
                )}
              </div>

              {/* Manual File Import Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/60 dark:border-studio-borderDark/40">
                <button
                  onClick={handleImportBookmarksDialog}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark hover:border-studio-emerald text-slate-700 dark:text-slate-200 transition-all shadow-sm"
                >
                  <BookmarkIcon className="w-3.5 h-3.5 text-amber-500" />
                  <span>Import bookmarks.html</span>
                </button>

                <button
                  onClick={handleImportPasswordsDialog}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark hover:border-studio-emerald text-slate-700 dark:text-slate-200 transition-all shadow-sm"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-blue-500" />
                  <span>Import passwords.csv</span>
                </button>
              </div>

              {importerFeedback && (
                <div
                  className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-xl ${
                    importerFeedback.type === 'success'
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                  }`}
                >
                  {importerFeedback.type === 'success' ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{importerFeedback.message}</span>
                </div>
              )}

              {/* Saved Account Credentials Vault (1-Click Copy) */}
              <div className="pt-2 border-t border-slate-200/60 dark:border-studio-borderDark/40 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-studio-emerald" />
                    Profile Password Vault ({vaultCredentials.length} saved accounts)
                  </h4>
                  <span className="text-[10px] text-slate-400">1-click copy when signing into sites</span>
                </div>

                <div className="max-h-44 overflow-y-auto no-scrollbar space-y-1.5 pr-1">
                  {vaultCredentials.length > 0 ? (
                    vaultCredentials.map((cred) => {
                      const isRevealed = !!showPasswords[cred.id];
                      return (
                        <div
                          key={cred.id}
                          className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark/60 text-xs"
                        >
                          <div className="min-w-0 flex-1 mr-2">
                            <div className="font-bold text-slate-800 dark:text-slate-200 truncate">
                              {cred.name || cred.url}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              {cred.username} • {isRevealed ? cred.password : '••••••••'}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => handleCopyText(cred.username, `user-${cred.id}`)}
                              className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-studio-slateDark hover:bg-studio-emerald hover:text-white transition-all text-[10px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1"
                              title="Copy Username / Email"
                            >
                              {copiedKey === `user-${cred.id}` ? <Check className="w-3 h-3 text-white" /> : <Copy className="w-3 h-3" />}
                              <span>{copiedKey === `user-${cred.id}` ? 'Copied' : 'User'}</span>
                            </button>

                            <button
                              onClick={() => handleCopyText(cred.password, `pass-${cred.id}`)}
                              className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-studio-slateDark hover:bg-studio-emerald hover:text-white transition-all text-[10px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1"
                              title="Copy Password"
                            >
                              {copiedKey === `pass-${cred.id}` ? <Check className="w-3 h-3 text-white" /> : <Copy className="w-3 h-3" />}
                              <span>{copiedKey === `pass-${cred.id}` ? 'Copied' : 'Pass'}</span>
                            </button>

                            <button
                              onClick={() =>
                                setShowPasswords((prev) => ({ ...prev, [cred.id]: !prev[cred.id] }))
                              }
                              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
                              title={isRevealed ? 'Hide Password' : 'Show Password'}
                            >
                              {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            </button>

                            <button
                              onClick={() => handleDeleteCredential(cred.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-500"
                              title="Delete from Vault"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-3 text-center text-xs text-slate-400">
                      No saved credentials in vault yet. Import a passwords.csv from Chrome / Edge to enable 1-click login copy.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Open Source Endpoints */}
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
              <Boxes className="w-3.5 h-3.5" />
              <span>Open-Source Studio Endpoints</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-studio-dark/60 border border-slate-200 dark:border-studio-borderDark/40 space-y-3">
              {[
                { key: 'postiz', label: 'Postiz (Social Scheduler)', def: 'http://localhost:3000' },
                { key: 'openwhispr', label: 'OpenWhispr (Voice Dictation)', def: 'http://localhost:8000' },
                { key: 'appflowy', label: 'AppFlowy (Docs & Wikis)', def: 'http://localhost:8080' },
                { key: 'nocodb', label: 'NocoDB (Client Tracker)', def: 'http://localhost:8082' },
                { key: 'voicestudio', label: 'VoiceStudio (Audio AI)', def: 'http://localhost:7860' },
                { key: 'openGenerativeAi', label: 'Open-Generative-AI (Local LLM)', def: 'http://localhost:5000' },
                { key: 'seedvr2', label: 'SeedVR2 (Video/Photo Upscaler)', def: 'http://localhost:7865' },
              ].map((item) => (
                <div key={item.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                  <label className="font-medium text-slate-700 dark:text-slate-300">
                    {item.label}
                  </label>
                  <input
                    type="text"
                    value={endpoints[item.key as keyof typeof endpoints] || ''}
                    onChange={(e) =>
                      handleEndpointChange(item.key as keyof typeof endpoints, e.target.value)
                    }
                    placeholder={item.def}
                    className="w-full sm:w-60 px-2.5 py-1 text-xs font-mono rounded-lg bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark focus:outline-none focus:ring-1 focus:ring-studio-emerald"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Storage & Isolated Sessions */}
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
              <Folder className="w-3.5 h-3.5" />
              <span>Permanent Storage (macOS & Windows)</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-studio-dark/60 border border-slate-200 dark:border-studio-borderDark/40 text-xs space-y-2 text-slate-600 dark:text-slate-400">
              <p>
                🔒 <strong className="text-slate-800 dark:text-slate-200">Partitions:</strong> Isolated session data stored in <code className="font-mono text-studio-emerald">Partitions/</code> in application data directory
              </p>
              <p>
                📸 <strong className="text-slate-800 dark:text-slate-200">Avatars:</strong> Custom headshots stored permanently in <code className="font-mono text-studio-emerald">avatars/</code>
              </p>
              <p>
                ⬇️ <strong className="text-slate-800 dark:text-slate-200">Downloads:</strong> 4K video and audio saved directly to <code className="font-mono text-studio-emerald">AKB Studio Downloads/</code>
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-slate-200 dark:border-studio-borderDark flex items-center justify-end gap-3 shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-studio-slateDark rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-5 py-2 text-xs font-semibold bg-studio-emerald hover:bg-studio-emeraldHover text-white rounded-xl shadow-md transition-all cursor-pointer"
          >
            {saved ? <Check className="w-4 h-4" /> : null}
            <span>{saved ? 'Saved!' : 'Save Settings'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
