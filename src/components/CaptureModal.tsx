import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Video,
  Square,
  Monitor,
  Laptop,
  Palette,
  FolderOpen,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

interface CaptureSource {
  id: string;
  name: string;
  thumbnail: string;
  appIcon: string | null;
}

interface CaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CAPTURE_DIR = '~/Downloads/AKB Studio Captures';

export const CaptureModal: React.FC<CaptureModalProps> = ({ isOpen, onClose }) => {
  const [sources, setSources] = useState<CaptureSource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [mode, setMode] = useState<'photo' | 'record'>('photo');
  const [mockup, setMockup] = useState(false);
  const [emeraldBg, setEmeraldBg] = useState(false);
  const [busy, setBusy] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [status, setStatus] = useState('');
  const [statusKind, setStatusKind] = useState<'info' | 'success' | 'error'>('info');
  const [previewUrl, setPreviewUrl] = useState('');

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopTracks();
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!isOpen) {
      stopRecording();
      return;
    }
    setStatus('');
    setPreviewUrl('');
    (async () => {
      try {
        const found = (await window.akbStudio?.getCaptureSources?.()) || [];
        if (!mountedRef.current) return;
        setSources(found);
        const screen = found.find((s) => s.id.startsWith('screen')) || found[0];
        if (screen) setSelectedSourceId(screen.id);
      } catch (err: any) {
        showStatus(`Could not load capture sources: ${err?.message || err}`, 'error');
      }
    })();
  }, [isOpen]);

  const showStatus = (message: string, kind: 'info' | 'success' | 'error' = 'info') => {
    setStatus(message);
    setStatusKind(kind);
  };

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  const getStream = async (): Promise<MediaStream> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Screen capture is unavailable in this window.');
    }
    if (!selectedSourceId) {
      throw new Error('Select a screen or window to capture first.');
    }
    const constraints = {
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: selectedSourceId,
          maxWidth: 3840,
          maxHeight: 2160,
        },
      },
    } as unknown as MediaStreamConstraints;
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    streamRef.current = stream;
    return stream;
  };

  const renderFrame = (source: HTMLVideoElement): HTMLCanvasElement => {
    const w = source.videoWidth || 1280;
    const h = source.videoHeight || 720;

    if (!mockup) {
      const canvas = document.createElement('canvas');
      if (emeraldBg) {
        const pad = Math.round(Math.min(w, h) * 0.035);
        canvas.width = w + pad * 2;
        canvas.height = h + pad * 2;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#064e3b';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(16,185,129,0.16)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(source, pad, pad, w, h);
      } else {
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d')!.drawImage(source, 0, 0, w, h);
      }
      return canvas;
    }

    const pad = Math.max(28, Math.round(w * 0.035));
    const bar = Math.max(38, Math.round(w * 0.032));
    const baseH = Math.max(26, Math.round(w * 0.022));
    const canvas = document.createElement('canvas');
    canvas.width = w + pad * 2;
    canvas.height = h + bar + pad + baseH;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = emeraldBg ? '#064e3b' : '#0b1e1b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (emeraldBg) {
      const glow = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      glow.addColorStop(0, 'rgba(16,185,129,0.35)');
      glow.addColorStop(1, 'rgba(6,78,59,0.05)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.fillStyle = '#111827';
    ctx.fillRect(pad, pad, w, bar + h);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(pad, pad, w, bar);
    const dotColors = ['#fb7185', '#fbbf24', '#34d399'];
    dotColors.forEach((color, i) => {
      ctx.beginPath();
      ctx.fillStyle = color;
      ctx.arc(pad + 22 + i * 24, pad + bar / 2, 6, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.drawImage(source, pad, pad + bar, w, h);

    ctx.fillStyle = emeraldBg ? '#10b981' : '#334155';
    ctx.beginPath();
    ctx.moveTo(pad - Math.round(w * 0.03), pad + bar + h);
    ctx.lineTo(pad + w + Math.round(w * 0.03), pad + bar + h);
    ctx.lineTo(pad + w + Math.round(w * 0.06), pad + bar + h + baseH);
    ctx.lineTo(pad - Math.round(w * 0.06), pad + bar + h + baseH);
    ctx.closePath();
    ctx.fill();
    return canvas;
  };

  const handleCapture = async () => {
    if (busy || isRecording) return;
    setBusy(true);
    showStatus('Capturing screen…');
    let video: HTMLVideoElement | null = null;
    try {
      const stream = await getStream();
      video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      if (video.videoWidth === 0) {
        await new Promise<void>((resolve) => {
          video!.onloadedmetadata = () => resolve();
        });
      }
      const canvas = renderFrame(video);
      const dataUrl = canvas.toDataURL('image/png');
      const result = await window.akbStudio?.saveScreenshot?.(dataUrl);
      if (result?.success) {
        showStatus(`Screenshot saved to ${result.path || CAPTURE_DIR} and copied to clipboard.`, 'success');
      } else {
        showStatus(result?.error || 'Could not save the screenshot.', 'error');
      }
    } catch (err: any) {
      showStatus(`Capture failed: ${err?.message || err}`, 'error');
    } finally {
      video?.pause();
      stopTracks();
      setBusy(false);
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopTracks();
    setIsRecording(false);
  };

  const handleStartRecording = async () => {
    if (busy || isRecording) return;
    setBusy(true);
    try {
      const stream = await getStream();
      const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(
        (type) => MediaRecorder.isTypeSupported(type)
      );
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 4_000_000,
      });
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        stopTracks();
        setIsRecording(false);
        const blob = new Blob(chunksRef.current, { type: mimeType || 'video/webm' });
        if (blob.size === 0) {
          showStatus('Recording was empty.', 'error');
          return;
        }
        setBusy(true);
        try {
          const buffer = await blob.arrayBuffer();
          const result = await window.akbStudio?.saveRecording?.(buffer);
          if (result?.success) {
            const url = URL.createObjectURL(blob);
            setPreviewUrl(url);
            showStatus(`Recording saved to ${result.path || CAPTURE_DIR}.`, 'success');
          } else {
            showStatus(result?.error || 'Could not save the recording.', 'error');
          }
        } catch (err: any) {
          showStatus(`Save failed: ${err?.message || err}`, 'error');
        } finally {
          setBusy(false);
        }
      };
      recorder.start(1000);
      recorderRef.current = recorder;
      setSeconds(0);
      setIsRecording(true);
      showStatus('Recording your screen… click Stop when finished.');
      timerRef.current = window.setInterval(() => setSeconds((prev) => prev + 1), 1000);
    } catch (err: any) {
      showStatus(`Could not start recording: ${err?.message || err}`, 'error');
      stopTracks();
    } finally {
      setBusy(false);
    }
  };

  if (!isOpen) return null;

  const selected = sources.find((s) => s.id === selectedSourceId);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-md p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isRecording) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl bg-studio-cardDark/95 dark:bg-studio-cardDark/95 border border-studio-borderDark shadow-2xl text-slate-100">
        <div className="flex items-center justify-between px-6 py-4 border-b border-studio-borderDark/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-studio-emerald/15 flex items-center justify-center text-studio-emerald">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Studio Capture</h2>
              <p className="text-[11px] text-slate-400">Screenshots & screen recordings saved to {CAPTURE_DIR}</p>
            </div>
          </div>
          <button
            onClick={() => {
              if (!isRecording) onClose();
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex gap-2 p-1.5 rounded-2xl bg-studio-dark/80 border border-studio-borderDark/70">
            <button
              onClick={() => setMode('photo')}
              disabled={isRecording}
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold transition-all ${
                mode === 'photo' ? 'bg-studio-emerald text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Camera className="w-4 h-4" /> Screenshot
            </button>
            <button
              onClick={() => setMode('record')}
              disabled={isRecording}
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold transition-all ${
                mode === 'record' ? 'bg-studio-emerald text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Video className="w-4 h-4" /> Record Screen
            </button>
          </div>

          <div>
            <div className="flex items-center gap-2 mb-3 text-xs font-semibold text-slate-300">
              <Monitor className="w-4 h-4 text-studio-emerald" />
              Capture Source
              <span className="font-normal text-slate-500">({sources.length} available)</span>
            </div>
            {sources.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-studio-borderDark p-8 text-center text-xs text-slate-500">
                No sources found. Allow screen recording permission, then reopen Studio Capture.
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 max-h-64 overflow-y-auto pr-1">
                {sources.map((source) => (
                  <button
                    key={source.id}
                    onClick={() => setSelectedSourceId(source.id)}
                    disabled={isRecording}
                    className={`rounded-2xl overflow-hidden border text-left transition-all ${
                      selectedSourceId === source.id
                        ? 'border-studio-emerald ring-2 ring-studio-emerald/40'
                        : 'border-studio-borderDark hover:border-studio-emerald/60'
                    }`}
                  >
                    <img src={source.thumbnail} alt="" className="w-full h-24 object-cover bg-black" />
                    <div className="flex items-center gap-1.5 px-2 py-1.5 text-[11px] truncate">
                      {source.appIcon && <img src={source.appIcon} alt="" className="w-3.5 h-3.5" />}
                      <span className="truncate text-slate-300">{source.name}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-studio-borderDark bg-studio-dark/60 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-300">Export Style</div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setMockup((v) => !v)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                  mockup
                    ? 'bg-studio-emerald/20 border-studio-emerald text-studio-emerald'
                    : 'border-studio-borderDark text-slate-400 hover:text-white'
                }`}
                title="Wrap the screenshot in a 1-click laptop / browser mockup frame"
              >
                <Laptop className="w-4 h-4" />
                Laptop / Browser Mockup
                <span className={`w-2 h-2 rounded-full ${mockup ? 'bg-studio-emerald' : 'bg-slate-600'}`} />
              </button>
              <button
                onClick={() => setEmeraldBg((v) => !v)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                  emeraldBg
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                    : 'border-studio-borderDark text-slate-400 hover:text-white'
                }`}
                title="Use an emerald gradient background for the mockup"
              >
                <Palette className="w-4 h-4" />
                Emerald Background
                <span className={`w-2 h-2 rounded-full ${emeraldBg ? 'bg-emerald-400' : 'bg-slate-600'}`} />
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Mockup and background apply to screenshots. {selected ? `Selected: ${selected.name}` : 'Select a source above.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {mode === 'photo' ? (
              <button
                onClick={handleCapture}
                disabled={busy || isRecording || !selectedSourceId}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover disabled:opacity-50 text-white text-xs font-bold shadow-md transition-colors"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                Capture Screenshot
              </button>
            ) : isRecording ? (
              <button
                onClick={stopRecording}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold shadow-md transition-colors"
              >
                <Square className="w-4 h-4 fill-current" />
                Stop Recording ({String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')})
              </button>
            ) : (
              <button
                onClick={handleStartRecording}
                disabled={busy || !selectedSourceId}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-500/90 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold shadow-md transition-colors"
              >
                <Video className="w-4 h-4" />
                Start Screen Recording
              </button>
            )}
            <button
              onClick={() => window.akbStudio?.openCapturesFolder?.()}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-studio-borderDark text-slate-300 hover:text-white hover:bg-white/5 text-xs font-semibold transition-colors"
            >
              <FolderOpen className="w-4 h-4 text-studio-emerald" />
              Open Captures Folder
            </button>
          </div>

          {status && (
            <div
              className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs ${
                statusKind === 'success'
                  ? 'bg-studio-emerald/10 text-emerald-300'
                  : statusKind === 'error'
                  ? 'bg-rose-500/10 text-rose-300'
                  : 'bg-white/5 text-slate-300'
              }`}
            >
              {statusKind === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : statusKind === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
              )}
              <span className="break-all">{status}</span>
            </div>
          )}

          {previewUrl && (
            <video src={previewUrl} controls className="w-full rounded-2xl border border-studio-borderDark bg-black max-h-64" />
          )}
        </div>
      </div>
    </div>
  );
};
