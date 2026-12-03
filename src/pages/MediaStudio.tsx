import React, { useEffect, useRef, useState } from 'react';
import {
  Film,
  FolderOpen,
  Minimize2,
  Crop,
  Music,
  Upload,
  Play,
  Pause,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Download,
  MonitorPlay,
  Plus,
  Trash2,
  Gauge,
  RotateCw,
  Volume2,
  Image as ImageIcon,
  Layers,
  SkipBack,
  SkipForward,
} from 'lucide-react';

type MediaOperation =
  | 'multi-cut-join'
  | 'shrink'
  | 'crop-social'
  | 'speed'
  | 'rotate-flip'
  | 'audio-mixer'
  | 'still'
  | 'extract-audio';

type DragMode = 'playhead' | 'in' | 'out';

interface MediaFile {
  path: string;
  name: string;
  thumbnail?: string;
  duration?: string;
  durationSeconds?: number;
  width?: number;
  height?: number;
  hasAudio?: boolean;
  isVideo?: boolean;
}

interface ClipSegment {
  id: number;
  start: number;
  end: number;
}

interface MediaStudioProps {
  isActive?: boolean;
}

const VIDEO_EXTENSIONS = ['mp4', 'mov', 'mkv', 'webm', 'm4v'];

const isVideoFile = (name: string): boolean =>
  VIDEO_EXTENSIONS.includes(name.split('.').pop()?.toLowerCase() || '');

const pad = (value: number, size = 2): string => String(Math.floor(Math.abs(value))).padStart(size, '0');

const formatTimecode = (seconds: number): string => {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe % 1) * 30);
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)}:${pad(frames)}`;
};

const toFFTime = (seconds: number): string => {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const millis = Math.floor((safe % 1) * 1000);
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)}.${pad(millis, 3)}`;
};

const toFileUrl = (nativePath: string): string => {
  const normalized = nativePath.replace(/\\/g, '/');
  const fileUrl = normalized.startsWith('/') ? `file://${normalized}` : `file:///${normalized}`;
  return encodeURI(fileUrl).replace(/#/g, '%23').replace(/\?/g, '%3F');
};

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

const OPERATIONS: Array<{
  id: MediaOperation;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'multi-cut-join', label: 'Multi-Cut & Join', description: 'Cut several ranges and stitch them into one clean timeline export.', icon: Layers },
  { id: 'shrink', label: 'Shrink 1080p / 720p / 480p', description: 'Heavier H.264 compression for WhatsApp, Instagram, and quick client previews.', icon: Minimize2 },
  { id: 'crop-social', label: '9:16 Crop + Title Bar', description: 'Vertical Reels / Shorts crop with optional top title bar.', icon: Crop },
  { id: 'speed', label: 'Speed Control', description: 'Retime video and audio from 0.5× to 2× with pitch-preserving audio.', icon: Gauge },
  { id: 'rotate-flip', label: 'Rotate & Flip', description: 'Correct orientation with 90° / 180° / 270° rotation and horizontal / vertical flip.', icon: RotateCw },
  { id: 'audio-mixer', label: 'Audio Mixer', description: 'Adjust volume and add fade-in / fade-out while keeping video quality.', icon: Volume2 },
  { id: 'still', label: 'Still PNG / GIF', description: 'Export a single frame as PNG or an animated GIF loop from the selected range.', icon: ImageIcon },
  { id: 'extract-audio', label: 'Extract MP3', description: 'Pull high-quality MP3 audio out of any video file.', icon: Music },
];

export const MediaStudio: React.FC<MediaStudioProps> = ({ isActive = true }) => {
  const [file, setFile] = useState<MediaFile | null>(null);
  const [operation, setOperation] = useState<MediaOperation>('multi-cut-join');
  const [quality, setQuality] = useState<'1080p' | '720p' | '480p'>('1080p');
  const [processing, setProcessing] = useState(false);
  const [progressTime, setProgressTime] = useState('');
  const [result, setResult] = useState<{ success: boolean; path?: string; error?: string } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [videoSrc, setVideoSrc] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [timelineDuration, setTimelineDuration] = useState(30);
  const [timelineIn, setTimelineIn] = useState(0);
  const [timelineOut, setTimelineOut] = useState(30);
  const [segments, setSegments] = useState<ClipSegment[]>([]);
  const [dragMode, setDragMode] = useState<DragMode | null>(null);
  const [titleBar, setTitleBar] = useState(false);
  const [titleText, setTitleText] = useState('');
  const [speed, setSpeed] = useState(1);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [flip, setFlip] = useState<'none' | 'horizontal' | 'vertical'>('none');
  const [volume, setVolume] = useState(1);
  const [fadeIn, setFadeIn] = useState(0);
  const [fadeOut, setFadeOut] = useState(0);
  const [stillFormat, setStillFormat] = useState<'png' | 'gif'>('png');
  const [fps, setFps] = useState(10);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const previewToken = useRef(0);
  const timelineRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!window.akbStudio?.onMediaToolkitProgress) return;
    return window.akbStudio.onMediaToolkitProgress((data) => setProgressTime(data.time));
  }, []);

  useEffect(() => {
    if (!file) {
      setVideoSrc('');
      setCurrentTime(0);
      setTimelineDuration(30);
      setTimelineIn(0);
      setTimelineOut(30);
      setSegments([]);
      setVideoPlaying(false);
      return;
    }
    setVideoSrc(isVideoFile(file.name) ? toFileUrl(file.path) : '');
    setCurrentTime(0);
    const initialDuration = file.durationSeconds && file.durationSeconds > 0 ? file.durationSeconds : 30;
    setTimelineDuration(initialDuration);
    setTimelineIn(0);
    setTimelineOut(initialDuration);
    setSegments([]);
    setVideoPlaying(false);
  }, [file?.path]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play();
    } else {
      video.pause();
    }
  };

  useEffect(() => {
    if (!isActive) return;
    const handleKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key.toLowerCase() === 'i') {
        event.preventDefault();
        setTimelineIn(Math.max(0, Math.min(currentTime, timelineOut - 0.05)));
      } else if (event.key.toLowerCase() === 'o') {
        event.preventDefault();
        setTimelineOut(Math.min(timelineDuration, Math.max(currentTime, timelineIn + 0.05)));
      } else if (event.code === 'Space') {
        event.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isActive, currentTime, timelineDuration, timelineIn, timelineOut]);

  const loadPreview = async (nextFile: MediaFile) => {
    const token = ++previewToken.current;
    setPreviewError('');
    setFile(nextFile);
    if (!isVideoFile(nextFile.name)) {
      setPreviewLoading(false);
      return;
    }
    setPreviewLoading(true);
    try {
      const meta = await window.akbStudio?.mediaToolkitThumbnail?.(nextFile.path);
      if (token !== previewToken.current) return;
      if (meta?.success) {
        setFile({
          ...nextFile,
          isVideo: true,
          thumbnail: meta.thumbnail,
          duration: meta.duration,
          durationSeconds: meta.durationSeconds,
          width: meta.width,
          height: meta.height,
          hasAudio: meta.hasAudio,
        });
        if (meta.durationSeconds && meta.durationSeconds > 0) {
          setTimelineDuration(meta.durationSeconds);
          setTimelineOut(meta.durationSeconds);
        }
      } else {
        setFile({ ...nextFile, isVideo: true });
        setPreviewError(meta?.error || 'Preview is not available for this video.');
      }
    } catch (err: any) {
      if (token !== previewToken.current) return;
      setFile({ ...nextFile, isVideo: true });
      setPreviewError(err?.message || 'Preview is not available for this video.');
    } finally {
      if (token === previewToken.current) setPreviewLoading(false);
    }
  };

  const pickFile = async () => {
    try {
      const picked = await window.akbStudio?.mediaToolkitPickFile?.();
      if (picked) {
        setResult(null);
        setProgressTime('');
        await loadPreview(picked);
      }
    } catch (err: any) {
      setResult({ success: false, error: err?.message || 'Could not choose a file.' });
    }
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (!dropped) return;
    const nativePath =
      window.akbStudio?.getPathForFile?.(dropped) ||
      (dropped as any).path ||
      '';
    if (!nativePath) {
      setResult({ success: false, error: 'Could not resolve the dropped file path. Use the picker instead.' });
      return;
    }
    setResult(null);
    setProgressTime('');
    await loadPreview({ path: nativePath, name: dropped.name });
  };

  const seekTo = (seconds: number) => {
    const nextTime = clamp(seconds, 0, timelineDuration);
    setCurrentTime(nextTime);
    if (videoRef.current) videoRef.current.currentTime = nextTime;
  };

  const timeFromPointer = (event: React.PointerEvent<HTMLElement>): number => {
    const rect = timelineRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return currentTime;
    return clamp(((event.clientX - rect.left) / rect.width) * timelineDuration, 0, timelineDuration);
  };

  const applyDrag = (mode: DragMode, seconds: number) => {
    if (mode === 'playhead') {
      seekTo(seconds);
    } else if (mode === 'in') {
      setTimelineIn(Math.max(0, Math.min(seconds, timelineOut - 0.05)));
    } else {
      setTimelineOut(Math.min(timelineDuration, Math.max(seconds, timelineIn + 0.05)));
    }
  };

  const startDrag = (event: React.PointerEvent<HTMLElement>, mode: DragMode) => {
    event.preventDefault();
    event.stopPropagation();
    setDragMode(mode);
    event.currentTarget.setPointerCapture?.(event.pointerId);
    applyDrag(mode, timeFromPointer(event));
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragMode) return;
    applyDrag(dragMode, timeFromPointer(event));
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    setDragMode(null);
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      setDragMode(null);
    }
  };

  const addSegment = () => {
    if (timelineOut <= timelineIn + 0.05) return;
    setSegments((previous) => [
      ...previous,
      { id: Date.now() + Math.random(), start: timelineIn, end: timelineOut },
    ]);
  };

  const run = async () => {
    if (!file || processing) return;
    setProcessing(true);
    setProgressTime('');
    setResult(null);
    try {
      const opts: any = {
        inputPath: file.path,
        operation,
        trimStart: toFFTime(timelineIn),
        trimEnd: toFFTime(timelineOut),
        duration: timelineDuration,
        hasAudio: file.hasAudio,
      };
      if (operation === 'multi-cut-join') {
        opts.segments = segments.length
          ? segments.map(({ start, end }) => ({ start, end }))
          : [{ start: timelineIn, end: timelineOut }];
      }
      if (operation === 'shrink' || operation === 'crop-social') opts.quality = quality;
      if (operation === 'crop-social') {
        opts.cropMode = titleBar ? 'titlebar' : 'center';
        opts.titleText = titleText;
      }
      if (operation === 'speed') opts.speed = speed;
      if (operation === 'rotate-flip') {
        opts.rotation = rotation;
        opts.flip = flip;
      }
      if (operation === 'audio-mixer') {
        opts.volume = volume;
        opts.fadeIn = fadeIn;
        opts.fadeOut = fadeOut;
      }
      if (operation === 'still') {
        opts.stillFormat = stillFormat;
        opts.stillTime = toFFTime(timelineIn);
        opts.fps = fps;
      }
      const output = await window.akbStudio?.mediaToolkitProcess?.(opts);
      setResult(output || { success: false, error: 'Media processing is unavailable.' });
    } catch (err: any) {
      setResult({ success: false, error: err?.message || 'Media processing failed.' });
    } finally {
      setProcessing(false);
    }
  };

  const activeOp = OPERATIONS.find((op) => op.id === operation)!;
  const inPercent = timelineDuration > 0 ? (timelineIn / timelineDuration) * 100 : 0;
  const outPercent = timelineDuration > 0 ? (timelineOut / timelineDuration) * 100 : 100;
  const playheadPercent = timelineDuration > 0 ? (currentTime / timelineDuration) * 100 : 0;

  return (
    <div className="h-full overflow-y-auto p-8 select-text">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-studio-borderDark">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-fuchsia-500/10 dark:bg-fuchsia-500/20 flex items-center justify-center text-fuchsia-400">
              <Film className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Media Studio</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Visual timeline editing — cuts, shrink, vertical crop, speed, rotation, audio, and stills
              </p>
            </div>
          </div>
          <button
            onClick={() => window.akbStudio?.mediaToolkitOpenFolder?.()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-studio-slateDark border border-slate-200 dark:border-studio-borderDark text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-studio-emerald transition-colors"
            title="Open ~/Downloads/AKB Studio Downloads"
          >
            <FolderOpen className="w-3.5 h-3.5 text-studio-emerald" />
            Output Folder
          </button>
        </div>

        <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-md space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">1 · Choose a media file</div>
          <div
            onClick={pickFile}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-2xl p-7 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 dark:bg-studio-dark/50 transition-colors ${
              isDragging
                ? 'border-studio-emerald bg-studio-emerald/10'
                : 'border-slate-300 dark:border-studio-borderDark hover:border-studio-emerald dark:hover:border-studio-emerald'
            }`}
          >
            <Upload className="w-9 h-9 text-studio-emerald mb-2" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {file ? file.name : 'Click to pick or drop a video or audio file'}
            </p>
            <p className="text-xs text-slate-400 mt-1">MP4 · MOV · MKV · WEBM · MP3 · WAV · M4A</p>
          </div>
          {file && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(240px,1fr)] items-start">
              <div className="rounded-2xl overflow-hidden bg-black border border-slate-200 dark:border-studio-borderDark">
                {file.isVideo ? (
                  <video
                    ref={videoRef}
                    src={videoSrc}
                    poster={file.thumbnail}
                    controls
                    playsInline
                    className="w-full aspect-video object-contain"
                    onLoadedMetadata={(event) => {
                      const duration = event.currentTarget.duration;
                      if (Number.isFinite(duration) && duration > 0) {
                        setTimelineDuration(duration);
                        setTimelineOut((previous) => (previous <= 0 || previous > duration ? duration : previous));
                      }
                    }}
                    onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                    onPlay={() => setVideoPlaying(true)}
                    onPause={() => setVideoPlaying(false)}
                    onEnded={() => setVideoPlaying(false)}
                  />
                ) : (
                  <div className="aspect-video flex flex-col items-center justify-center gap-2 text-slate-400">
                    <Music className="w-10 h-10" />
                    <span className="text-xs font-semibold">Audio source — timeline tools apply to exported video wrappers</span>
                  </div>
                )}
              </div>
              <div className="min-w-0 space-y-2">
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{file.name}</div>
                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  <MonitorPlay className="w-3.5 h-3.5 text-studio-emerald shrink-0" />
                  <span className="truncate">{file.path}</span>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {file.isVideo && file.duration && (
                    <span className="px-2 py-1 rounded-lg bg-studio-emerald/10 text-studio-emerald font-semibold">
                      Duration {file.duration}
                    </span>
                  )}
                  {file.isVideo && file.width && file.height && (
                    <span className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 font-semibold">
                      {file.width}×{file.height}
                    </span>
                  )}
                  <span className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 font-semibold">
                    {file.hasAudio === false ? 'No audio track' : 'Audio track ready'}
                  </span>
                </div>
                {previewLoading && (
                  <div className="flex items-center gap-2 text-[11px] text-studio-emerald">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Generating preview…
                  </div>
                )}
                {previewError && (
                  <div className="flex items-start gap-2 text-[11px] text-rose-500">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    {previewError}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {file?.isVideo && (
          <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-md space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">2 · Visual timeline</div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Drag handles or press <kbd className="px-1 rounded bg-slate-100 dark:bg-white/10">I</kbd> / <kbd className="px-1 rounded bg-slate-100 dark:bg-white/10">O</kbd> at the playhead
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => seekTo(currentTime - 1)}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:text-studio-emerald transition-colors"
                  title="Back 1 second"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  onClick={togglePlay}
                  className="p-2 rounded-xl bg-studio-emerald text-white hover:bg-studio-emeraldHover transition-colors"
                  title={videoPlaying ? 'Pause' : 'Play'}
                >
                  {videoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                </button>
                <button
                  onClick={() => seekTo(currentTime + 1)}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:text-studio-emerald transition-colors"
                  title="Forward 1 second"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between font-mono text-xs">
              <span className="text-slate-500">IN {formatTimecode(timelineIn)}</span>
              <span className="text-studio-emerald font-bold">PLAYHEAD {formatTimecode(currentTime)}</span>
              <span className="text-slate-500">OUT {formatTimecode(timelineOut)}</span>
            </div>

            <div
              ref={timelineRef}
              onPointerDown={(event) => startDrag(event, 'playhead')}
              onPointerMove={handlePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className="relative h-16 rounded-2xl bg-slate-100 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark touch-none cursor-crosshair overflow-hidden"
            >
              <div className="absolute left-0 right-0 top-3 h-1.5 bg-slate-300 dark:bg-white/10" />
              <div
                className="absolute top-3 h-1.5 bg-studio-emerald"
                style={{ left: `${inPercent}%`, width: `${Math.max(0, outPercent - inPercent)}%` }}
              />
              {segments.map((segment) => (
                <div
                  key={segment.id}
                  className="absolute bottom-2 h-2 rounded-full bg-fuchsia-400/70"
                  style={{
                    left: `${(segment.start / timelineDuration) * 100}%`,
                    width: `${((segment.end - segment.start) / timelineDuration) * 100}%`,
                  }}
                />
              ))}
              <button
                onClick={(event) => event.stopPropagation()}
                onPointerDown={(event) => startDrag(event, 'in')}
                className="absolute top-0 bottom-0 w-4 -ml-2 bg-studio-emerald/80 hover:bg-studio-emerald cursor-ew-resize"
                style={{ left: `${inPercent}%` }}
                title="Drag In point"
              />
              <button
                onClick={(event) => event.stopPropagation()}
                onPointerDown={(event) => startDrag(event, 'out')}
                className="absolute top-0 bottom-0 w-4 -ml-2 bg-fuchsia-500/80 hover:bg-fuchsia-500 cursor-ew-resize"
                style={{ left: `${outPercent}%` }}
                title="Drag Out point"
              />
              <div
                onPointerDown={(event) => startDrag(event, 'playhead')}
                className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(255,255,255,0.8)] cursor-ew-resize"
                style={{ left: `${playheadPercent}%` }}
              >
                <div className="absolute -top-0.5 -left-1.5 w-3.5 h-3.5 rotate-45 bg-white rounded-sm" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={addSegment}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-studio-emerald/10 text-studio-emerald border border-studio-emerald/30 text-xs font-semibold hover:bg-studio-emerald/20 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Clip Segment
              </button>
              {segments.map((segment, index) => (
                <div
                  key={segment.id}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-studio-borderDark text-[11px] text-slate-600 dark:text-slate-300"
                >
                  <span className="font-mono">
                    {index + 1}: {formatTimecode(segment.start)} → {formatTimecode(segment.end)}
                  </span>
                  <button
                    onClick={() => setSegments((previous) => previous.filter((item) => item.id !== segment.id))}
                    className="text-slate-400 hover:text-rose-500 transition-colors"
                    title="Remove segment"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {segments.length === 0 && (
                <span className="text-[11px] text-slate-400">No extra segments — export uses the full In/Out range.</span>
              )}
            </div>
          </div>
        )}

        <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-md space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">3 · Pick an operation</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {OPERATIONS.map((op) => {
              const Icon = op.icon;
              const active = operation === op.id;
              return (
                <button
                  key={op.id}
                  onClick={() => { setOperation(op.id); setResult(null); }}
                  className={`flex items-start gap-3 p-4 rounded-2xl border text-left transition-all ${
                    active
                      ? 'border-studio-emerald bg-studio-emerald/10 ring-1 ring-studio-emerald/40'
                      : 'border-slate-200 dark:border-studio-borderDark hover:border-studio-emerald/60'
                  }`}
                >
                  <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-studio-emerald' : 'text-slate-400'}`} />
                  <div>
                    <div className={`text-xs font-bold ${active ? 'text-studio-emerald' : 'text-slate-800 dark:text-slate-200'}`}>{op.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">{op.description}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {(operation === 'shrink' || operation === 'crop-social') && (
            <label className="block pt-2">
              <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Output quality</span>
              <select
                value={quality}
                onChange={(event) => setQuality(event.target.value as '1080p' | '720p' | '480p')}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-studio-emerald"
              >
                <option value="1080p">1080p — best quality</option>
                <option value="720p">720p — balanced</option>
                <option value="480p">480p — smallest file</option>
              </select>
            </label>
          )}

          {operation === 'crop-social' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={titleBar}
                  onChange={(event) => setTitleBar(event.target.checked)}
                  className="accent-studio-emerald"
                />
                Add title bar
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Title text</span>
                <input
                  value={titleText}
                  disabled={!titleBar}
                  onChange={(event) => setTitleText(event.target.value)}
                  placeholder="Client name / campaign"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-studio-emerald"
                />
              </label>
            </div>
          )}

          {operation === 'speed' && (
            <label className="block pt-2">
              <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Playback speed — {speed.toFixed(2)}×</span>
              <input
                type="range"
                min="0.5"
                max="2"
                step="0.05"
                value={speed}
                onChange={(event) => setSpeed(Number(event.target.value))}
                className="w-full accent-studio-emerald"
              />
            </label>
          )}

          {operation === 'rotate-flip' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Rotation</span>
                <select
                  value={rotation}
                  onChange={(event) => setRotation(Number(event.target.value) as 0 | 90 | 180 | 270)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-studio-emerald"
                >
                  <option value={0}>No rotation</option>
                  <option value={90}>Rotate 90°</option>
                  <option value={180}>Rotate 180°</option>
                  <option value={270}>Rotate 270°</option>
                </select>
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Flip</span>
                <select
                  value={flip}
                  onChange={(event) => setFlip(event.target.value as 'none' | 'horizontal' | 'vertical')}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-studio-emerald"
                >
                  <option value="none">No flip</option>
                  <option value="horizontal">Horizontal</option>
                  <option value="vertical">Vertical</option>
                </select>
              </label>
            </div>
          )}

          {operation === 'audio-mixer' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Volume — {volume.toFixed(2)}×</span>
                <input
                  type="range"
                  min="0"
                  max="3"
                  step="0.05"
                  value={volume}
                  onChange={(event) => setVolume(Number(event.target.value))}
                  className="w-full accent-studio-emerald"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Fade in (seconds)</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={fadeIn}
                  onChange={(event) => setFadeIn(Number(event.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-studio-emerald"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Fade out (seconds)</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={fadeOut}
                  onChange={(event) => setFadeOut(Number(event.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-studio-emerald"
                />
              </label>
            </div>
          )}

          {operation === 'still' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Format</span>
                <select
                  value={stillFormat}
                  onChange={(event) => setStillFormat(event.target.value as 'png' | 'gif')}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-studio-emerald"
                >
                  <option value="png">PNG still frame</option>
                  <option value="gif">Animated GIF</option>
                </select>
              </label>
              {stillFormat === 'gif' && (
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">GIF FPS</span>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={fps}
                    onChange={(event) => setFps(Number(event.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-studio-emerald"
                  />
                </label>
              )}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">4 · Run</div>
              <p className="text-[11px] text-slate-400 mt-1">
                Using bundled ffmpeg · output → ~/Downloads/AKB Studio Downloads/
              </p>
            </div>
            <button
              onClick={run}
              disabled={!file || processing}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover disabled:opacity-50 text-white text-xs font-bold shadow-md transition-colors"
            >
              {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
              {processing ? 'Processing…' : `Run ${activeOp.label}`}
            </button>
          </div>

          {processing && (
            <div className="rounded-xl bg-studio-emerald/10 border border-studio-emerald/25 px-3 py-2.5 text-xs text-studio-emerald flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ffmpeg is working… {progressTime ? `at ${progressTime}` : 'starting'}
            </div>
          )}

          {result && (
            <div className={`rounded-xl px-3 py-2.5 text-xs flex items-start gap-2 ${
              result.success
                ? 'bg-emerald-500/10 border border-emerald-500/25 text-emerald-500 dark:text-emerald-300'
                : 'bg-rose-500/10 border border-rose-500/25 text-rose-500'
            }`}>
              {result.success ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <div className="min-w-0 flex-1 break-all">
                {result.success ? `Saved: ${result.path}` : result.error}
              </div>
              {result.success && result.path && (
                <button
                  onClick={() => window.akbStudio?.mediaToolkitOpenOutput?.(result.path!)}
                  className="shrink-0 flex items-center gap-1 underline hover:no-underline"
                >
                  <Download className="w-3.5 h-3.5" /> Show
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
