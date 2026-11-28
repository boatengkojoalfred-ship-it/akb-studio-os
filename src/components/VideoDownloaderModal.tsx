import React, { useState, useEffect } from 'react';
import {
  Download,
  X,
  FileVideo,
  Music,
  FolderOpen,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Play,
  Pause,
  Volume2,
  Sparkles,
  Maximize2,
  ChevronRight,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { DownloadProgress } from '../types';

interface VideoDownloaderModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialUrl: string;
}

export const VideoDownloaderModal: React.FC<VideoDownloaderModalProps> = ({
  isOpen,
  onClose,
  initialUrl,
}) => {
  const [url, setUrl] = useState(initialUrl);
  const [format, setFormat] = useState<'mp4' | 'mp3'>('mp4');
  const [quality, setQuality] = useState('best');
  const [videoInfo, setVideoInfo] = useState<{ title: string; thumbnail?: string; duration?: number } | null>(null);
  const [isLoadingInfo, setIsLoadingInfo] = useState(false);
  const [downloads, setDownloads] = useState<DownloadProgress[]>([]);
  const [playingMedia, setPlayingMedia] = useState<{ path: string; title: string; format: 'mp4' | 'mp3' } | null>(null);

  useEffect(() => {
    setUrl(initialUrl);
    if (initialUrl && initialUrl.startsWith('http')) {
      fetchInfo(initialUrl);
    }
  }, [initialUrl, isOpen]);

  // Notify Electron main process when drawer opens/closes so WebContentsView bounds adjust dynamically
  useEffect(() => {
    if (window.akbStudio && typeof window.akbStudio.setDrawerOpen === 'function') {
      window.akbStudio.setDrawerOpen(isOpen);
    }
  }, [isOpen]);

  useEffect(() => {
    const unsub = window.akbStudio.onDownloadProgress((item) => {
      setDownloads((prev) => {
        const idx = prev.findIndex((d) => d.id === item.id);
        if (idx !== -1) {
          const updated = [...prev];
          updated[idx] = item;
          return updated;
        } else {
          return [item, ...prev];
        }
      });
    });
    return unsub;
  }, []);

  const fetchInfo = async (targetUrl: string) => {
    if (!targetUrl || !targetUrl.startsWith('http')) return;
    setIsLoadingInfo(true);
    try {
      const info = await window.akbStudio.getVideoInfo(targetUrl);
      setVideoInfo(info);
    } catch {
      setVideoInfo(null);
    } finally {
      setIsLoadingInfo(false);
    }
  };

  const handleStartDownload = async () => {
    if (!url.trim()) return;
    try {
      await window.akbStudio.startDownload(url.trim(), format, quality, videoInfo?.title);
    } catch (err) {
      console.error('Download start failed:', err);
    }
  };

  const handleReveal = (path?: string) => {
    if (path) {
      window.akbStudio.showInFolder(path);
    }
  };

  const handlePlayMedia = (item: DownloadProgress) => {
    if (!item.outputPath) return;
    setPlayingMedia({
      path: item.outputPath,
      title: item.title,
      format: item.format,
    });
  };

  const activeDownloadingCount = downloads.filter(
    (d) => d.status === 'downloading' || d.status === 'converting' || d.status === 'queued'
  ).length;

  return (
    <aside
      className={`fixed top-[84px] right-0 w-[420px] h-[calc(100vh-84px)] bg-white/95 dark:bg-studio-dark/95 backdrop-blur-2xl border-l border-slate-200 dark:border-studio-borderDark shadow-2xl z-40 flex flex-col transition-transform duration-300 ${
        isOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-studio-borderDark bg-slate-50/50 dark:bg-studio-cardDark/50">
        <div className="flex items-center gap-2">
          <Download className="w-4 h-4 text-studio-emerald" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Universal Video & Audio Downloader</h3>
          {activeDownloadingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-studio-emerald text-white text-[10px] font-bold animate-pulse">
              {activeDownloadingCount} active
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => window.akbStudio.getDownloadsDir().then((dir) => window.akbStudio.showInFolder(dir))}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-studio-slateDark transition-colors"
            title="Open Downloads Folder"
          >
            <FolderOpen className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-studio-slateDark transition-colors"
            title="Close Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Drawer Content */}
      <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
        {/* In-App Media Player Card (Plays local MP4 / MP3 via akb-media:// protocol) */}
        {playingMedia && (
          <div className="p-3 rounded-2xl bg-slate-900 text-white shadow-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 min-w-0">
                {playingMedia.format === 'mp4' ? (
                  <FileVideo className="w-4 h-4 text-studio-emerald shrink-0" />
                ) : (
                  <Music className="w-4 h-4 text-studio-emerald shrink-0" />
                )}
                <span className="text-xs font-semibold truncate max-w-[280px]">
                  {playingMedia.title}
                </span>
              </div>
              <button
                onClick={() => setPlayingMedia(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                title="Close Player"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {playingMedia.format === 'mp4' ? (
              <video
                key={playingMedia.path}
                src={`akb-media://play?path=${encodeURIComponent(playingMedia.path)}`}
                controls
                autoPlay
                className="w-full rounded-xl bg-black max-h-52 object-contain shadow-inner"
              />
            ) : (
              <div className="p-2 rounded-xl bg-slate-800/80">
                <audio
                  key={playingMedia.path}
                  src={`akb-media://play?path=${encodeURIComponent(playingMedia.path)}`}
                  controls
                  autoPlay
                  className="w-full"
                />
              </div>
            )}
          </div>
        )}

        {/* URL Input */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Media URL (YouTube, TikTok, IG, FB, X, Pinterest)
          </label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Paste media link from active tab..."
              className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-studio-emerald"
            />
            <button
              type="button"
              onClick={() => fetchInfo(url)}
              disabled={isLoadingInfo || !url.trim()}
              className="px-2.5 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-studio-slateDark hover:bg-slate-200 dark:hover:bg-studio-borderDark rounded-xl transition-colors disabled:opacity-50"
            >
              {isLoadingInfo ? <Loader2 className="w-3.5 h-3.5 animate-spin text-studio-emerald" /> : 'Inspect'}
            </button>
          </div>
        </div>

        {/* Video Metadata Preview */}
        {isLoadingInfo ? (
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-studio-dark/50 text-xs text-slate-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-studio-emerald" />
            <span>Inspecting media with yt-dlp...</span>
          </div>
        ) : videoInfo?.title ? (
          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs flex items-center gap-2.5">
            {videoInfo.thumbnail ? (
              <img src={videoInfo.thumbnail} alt="" className="w-12 h-9 object-cover rounded-lg shrink-0" />
            ) : (
              <FileVideo className="w-5 h-5 text-studio-emerald shrink-0" />
            )}
            <div className="min-w-0">
              <p className="font-semibold text-slate-900 dark:text-white truncate">{videoInfo.title}</p>
              <p className="text-[10px] text-studio-emerald mt-0.5">Ready for background extraction</p>
            </div>
          </div>
        ) : null}

        {/* Format & Quality Selector */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Format
            </label>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setFormat('mp4')}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                  format === 'mp4'
                    ? 'bg-studio-emerald text-white border-studio-emerald shadow-sm'
                    : 'border-slate-200 dark:border-studio-borderDark text-slate-600 dark:text-slate-400'
                }`}
              >
                <FileVideo className="w-3 h-3" />
                <span>MP4 Video</span>
              </button>
              <button
                type="button"
                onClick={() => setFormat('mp3')}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                  format === 'mp3'
                    ? 'bg-studio-emerald text-white border-studio-emerald shadow-sm'
                    : 'border-slate-200 dark:border-studio-borderDark text-slate-600 dark:text-slate-400'
                }`}
              >
                <Music className="w-3 h-3" />
                <span>MP3 Audio</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Quality
            </label>
            <select
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-studio-emerald"
            >
              <option value="best">MP4 Video (4K / Best)</option>
              <option value="1080p">MP4 Video (1080p Full HD)</option>
              <option value="720p">MP4 Video (720p HD)</option>
            </select>
          </div>
        </div>

        {/* Start Download Button */}
        <button
          onClick={handleStartDownload}
          disabled={!url.trim()}
          className="w-full py-2.5 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover text-white font-semibold text-xs shadow-md disabled:opacity-50 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Queue Download in Background</span>
        </button>

        {/* Active Downloads Queue */}
        <div className="pt-2 border-t border-slate-200 dark:border-studio-borderDark space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Downloads Queue ({downloads.length})
            </span>
            {downloads.length > 0 && (
              <button
                type="button"
                onClick={() => setDownloads([])}
                className="text-[11px] font-medium text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 flex items-center gap-1 transition-colors px-2 py-0.5 rounded-lg hover:bg-slate-100 dark:hover:bg-studio-slateDark"
                title="Clear all downloads from queue"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear Queue</span>
              </button>
            )}
          </div>

          {downloads.length === 0 ? (
            <div className="text-center py-6 text-slate-400 text-xs">
              <Download className="w-6 h-6 mx-auto mb-1.5 opacity-40" />
              <span>No active downloads</span>
            </div>
          ) : (
            <div className="space-y-2 max-h-[380px] overflow-y-auto no-scrollbar pr-0.5">
              {downloads.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-studio-dark/60 border border-slate-200 dark:border-studio-borderDark/40 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold truncate max-w-[240px] text-slate-800 dark:text-slate-100">
                      {item.title}
                    </span>
                    <span className="font-mono text-[10px] text-studio-emerald font-bold">
                      {item.status === 'completed'
                        ? 'Done'
                        : item.status === 'error'
                        ? 'Failed'
                        : `${item.progress}%`}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-1.5 bg-slate-200 dark:bg-studio-borderDark rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        item.status === 'completed'
                          ? 'bg-studio-emerald'
                          : item.status === 'error'
                          ? 'bg-rose-500'
                          : 'bg-studio-emerald animate-pulse'
                      }`}
                      style={{ width: `${item.status === 'error' ? 100 : item.progress}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <div className="min-w-0 pr-2">
                      {item.status === 'error' ? (
                        <span
                          className="text-rose-500 dark:text-rose-400 flex items-center gap-1 font-medium truncate"
                          title={item.error || 'Download failed'}
                        >
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {item.error || 'Download failed. Play in tab to sniff stream.'}
                          </span>
                        </span>
                      ) : item.status === 'completed' ? (
                        <span className="text-studio-emerald flex items-center gap-1 font-medium">
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          <span>Ready for playback</span>
                        </span>
                      ) : item.status === 'converting' ? (
                        <span className="text-amber-500 dark:text-amber-400 flex items-center gap-1 font-medium animate-pulse">
                          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                          <span>Remuxing & converting to universal MP4...</span>
                        </span>
                      ) : (
                        <span>
                          {item.speed
                            ? `${item.speed} • ETA ${item.eta || 'calculating...'}`
                            : 'Downloading in background...'}
                        </span>
                      )}
                    </div>

                    {/* Completed Action Buttons: ▶ Play & Reveal in Finder */}
                    {item.status === 'completed' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => handlePlayMedia(item)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-studio-emerald/10 text-studio-emerald hover:bg-studio-emerald hover:text-white font-semibold transition-colors"
                          title="Play right inside AKB Studio"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>▶ Play</span>
                        </button>
                        <button
                          onClick={() => handleReveal(item.outputPath)}
                          className="flex items-center gap-1 px-2 py-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-medium hover:bg-slate-100 dark:hover:bg-studio-slateDark transition-colors"
                          title="Reveal in Finder"
                        >
                          <FolderOpen className="w-3 h-3" />
                          <span>Reveal in Finder</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
