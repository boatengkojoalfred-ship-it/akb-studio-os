import React, { useState, useRef } from 'react';
import { X, Upload, Camera, Check, User } from 'lucide-react';
import { Profile } from '../types';

interface AvatarUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetId: string; // 'hero-portrait' or profile.id
  targetName: string;
  onSuccess: (dataUrl: string) => void;
  profiles: Profile[];
}

export const AvatarUploadModal: React.FC<AvatarUploadModalProps> = ({
  isOpen,
  onClose,
  targetId,
  targetName,
  onSuccess,
  profiles,
}) => {
  const [selectedTarget, setSelectedTarget] = useState(targetId);
  const [preview, setPreview] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/png');
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setMimeType(file.type || 'image/png');
      const reader = new FileReader();
      reader.onload = () => {
        setPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handlePickViaDialog = async () => {
    try {
      if (window.akbStudio && typeof window.akbStudio.pickAvatarDialog === 'function') {
        const dataUrl = await window.akbStudio.pickAvatarDialog(selectedTarget);
        if (dataUrl) {
          onSuccess(dataUrl);
          onClose();
          return;
        }
      }
    } catch (err) {
      console.warn('Native dialog picker:', err);
    }
    fileInputRef.current?.click();
  };

  const handleSave = async () => {
    if (!preview) return;
    setIsSaving(true);
    try {
      const savedDataUrl = await window.akbStudio.saveAvatar(selectedTarget, preview, mimeType);
      onSuccess(savedDataUrl);
      onClose();
    } catch (err) {
      console.error('Failed to save avatar:', err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark shadow-2xl p-6 text-slate-800 dark:text-slate-100">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-studio-borderDark">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-studio-emerald" />
            <h3 className="text-lg font-semibold tracking-tight">Upload Custom Portrait</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-studio-slateDark transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
              Apply Portrait To
            </label>
            <select
              value={selectedTarget}
              onChange={(e) => setSelectedTarget(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl bg-slate-100 dark:bg-studio-slateDark border border-slate-200 dark:border-studio-borderDark focus:outline-none focus:ring-2 focus:ring-studio-emerald text-slate-800 dark:text-slate-100"
            >
              <option value="hero-portrait">🌟 Home Dashboard & Touch ID Lock Screen</option>
              <optgroup label="Google Profiles">
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    👤 {p.name} ({p.email || 'No email'})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handlePickViaDialog}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-studio-emerald/15 hover:bg-studio-emerald/25 text-studio-emerald text-xs font-semibold border border-studio-emerald/30 shadow-sm transition-all cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Choose Photo via macOS Finder</span>
            </button>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="mt-3 flex flex-col items-center justify-center border-2 border-dashed border-slate-300 dark:border-studio-borderDark hover:border-studio-emerald dark:hover:border-studio-emerald rounded-2xl p-6 cursor-pointer bg-slate-50/50 dark:bg-studio-dark/50 transition-all group"
          >
            {preview ? (
              <div className="relative group">
                <img
                  src={preview}
                  alt="Preview"
                  className="w-32 h-32 rounded-full object-cover border-4 border-studio-emerald shadow-lg"
                />
                <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-xs text-white font-medium">Click to change</span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-full bg-emerald-500/10 dark:bg-emerald-500/20 flex items-center justify-center text-studio-emerald mb-3 group-hover:scale-110 transition-transform">
                  <Upload className="w-8 h-8" />
                </div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Click to select photo or headshot
                </p>
                <p className="text-xs text-slate-400 mt-1">PNG, JPG, or WEBP (Saved permanently in userData/avatars)</p>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png, image/jpeg, image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <div className="text-xs text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-studio-dark/60 p-3 rounded-xl border border-slate-200 dark:border-studio-borderDark/40">
            💡 Headshots are stored permanently in your local macOS Application Support directory and will never be lost when updates occur.
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-studio-borderDark">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-studio-slateDark rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!preview || isSaving}
            className="flex items-center gap-2 px-5 py-2 text-sm font-medium bg-studio-emerald hover:bg-studio-emeraldHover text-white rounded-xl shadow-md disabled:opacity-50 transition-all cursor-pointer"
          >
            {isSaving ? (
              <span>Saving...</span>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>Save Portrait</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
