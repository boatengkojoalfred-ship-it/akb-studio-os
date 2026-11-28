import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  Square,
  Copy,
  Check,
  FilePlus,
  RotateCcw,
  Volume2,
  Play,
  Pause,
  Download,
  AlertCircle,
  Radio,
  Server,
  RefreshCw,
  Sliders,
} from 'lucide-react';

interface DictationScratchpadProps {
  onAppendToScratchpad: (text: string) => void;
}

export const DictationScratchpad: React.FC<DictationScratchpadProps> = ({
  onAppendToScratchpad,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [copied, setCopied] = useState(false);
  const [appended, setAppended] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micPermissionState, setMicPermissionState] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [micErrorMessage, setMicErrorMessage] = useState<string | null>(null);
  const [micError, setMicError] = useState<{
    type: 'no-device' | 'denied' | 'other';
    title: string;
    message: string;
  } | null>(null);

  // Audio Clip Recording state
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordedAudioSize, setRecordedAudioSize] = useState<string>('');
  const [isPlayingClip, setIsPlayingClip] = useState(false);

  // Local OpenWhispr server connection state
  const [openWhisprUrl, setOpenWhisprUrl] = useState('http://localhost:8000');
  const [openWhisprStatus, setOpenWhisprStatus] = useState<'checking' | 'connected' | 'offline'>('offline');
  const [isTestingOpenWhispr, setIsTestingOpenWhispr] = useState(false);

  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<any>(null);

  useEffect(() => {
    // Check macOS / browser mic permission on mount
    checkInitialMicPermission();
    testOpenWhisprConnection();

    // Check SpeechRecognition support
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onresult = (event: any) => {
          let currentInterim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const item = event.results[i];
            if (item.isFinal) {
              setTranscript((prev) => (prev ? prev + ' ' : '') + item[0].transcript.trim());
            } else {
              currentInterim += item[0].transcript;
            }
          }
          setInterimText(currentInterim);
        };

        recognition.onerror = (event: any) => {
          console.warn('Speech recognition notice:', event.error);
        };

        recognition.onend = () => {
          if (isRecording) {
            try {
              recognition.start();
            } catch {}
          }
        };

        recognitionRef.current = recognition;
      } catch (err) {
        console.warn('SpeechRecognition initialization notice:', err);
      }
    }

    return () => {
      stopAudioVisualizer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const checkInitialMicPermission = async () => {
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const audioInputs = devices.filter((d) => d.kind === 'audioinput');
          if (audioInputs.length === 0 && devices.length > 0) {
            setMicError({
              type: 'no-device',
              title: 'No Microphone Detected',
              message:
                'No microphone detected on this PC — plug in a microphone/headset or type directly in the scratchpad.',
            });
            return;
          }
        } catch {}
      }

      if (window.akbStudio?.checkMicPermission) {
        const granted = await window.akbStudio.checkMicPermission();
        if (granted) {
          setMicPermissionState('granted');
          return;
        }
      }
      if (navigator.permissions && navigator.permissions.query) {
        const status = await navigator.permissions.query({ name: 'microphone' as any });
        setMicPermissionState(status.state as any);
        status.onchange = () => {
          setMicPermissionState(status.state as any);
        };
      }
    } catch {
      // Ignore query errors
    }
  };

  const testOpenWhisprConnection = async (targetUrl = openWhisprUrl) => {
    setIsTestingOpenWhispr(true);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);
      const res = await fetch(targetUrl.replace(/\/+$/, '') + '/health', {
        signal: controller.signal,
        mode: 'no-cors',
      }).catch(async () => {
        return await fetch(targetUrl, { signal: controller.signal, mode: 'no-cors' });
      });
      clearTimeout(timeoutId);
      setOpenWhisprStatus('connected');
    } catch {
      setOpenWhisprStatus('offline');
    } finally {
      setIsTestingOpenWhispr(false);
    }
  };

  const startAudioVisualizer = async () => {
    setMicErrorMessage(null);
    setMicError(null);
    try {
      // Ask macOS permission if available
      if (window.akbStudio?.askMicPermission) {
        await window.akbStudio.askMicPermission();
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      streamRef.current = stream;
      setMicPermissionState('granted');
      setMicError(null);

      // Initialize MediaRecorder for local clip capture
      audioChunksRef.current = [];
      try {
        const mimeType = MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
        const mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };
        mediaRecorder.onstop = () => {
          if (audioChunksRef.current.length > 0) {
            const blob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType || 'audio/webm' });
            const url = URL.createObjectURL(blob);
            setRecordedAudioUrl(url);
            const kb = (blob.size / 1024).toFixed(1);
            setRecordedAudioSize(`${kb} KB`);
          }
        };
        mediaRecorder.start(250);
        mediaRecorderRef.current = mediaRecorder;
      } catch (err) {
        console.warn('MediaRecorder notice:', err);
      }

      // Initialize Web Audio Context for animated frequency bars
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.8;
      analyserRef.current = analyser;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      drawWaveform();
      return true;
    } catch (err: any) {
      console.warn('Microphone stream error:', err);
      const errName = err?.name || '';
      const errMsg = (err?.message || '').toLowerCase();

      const isNoDevice =
        errName === 'NotFoundError' ||
        errName === 'DevicesNotFoundError' ||
        errMsg.includes('requested device not found') ||
        errMsg.includes('device not found') ||
        errMsg.includes('notfounderror') ||
        errMsg.includes('no microphone');

      const isPermissionDenied =
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errMsg.includes('permission denied') ||
        errMsg.includes('notallowederror');

      if (isNoDevice) {
        setMicPermissionState('prompt');
        const msg =
          'No microphone detected on this PC — plug in a microphone/headset or type directly in the scratchpad.';
        setMicErrorMessage(msg);
        setMicError({
          type: 'no-device',
          title: 'No Microphone Detected',
          message: msg,
        });
      } else if (isPermissionDenied) {
        setMicPermissionState('denied');
        const msg =
          'Microphone permission denied. Please allow microphone access in Windows Settings (Privacy & security > Microphone) or macOS System Settings.';
        setMicErrorMessage(msg);
        setMicError({
          type: 'denied',
          title: 'Microphone Permission Denied',
          message: msg,
        });
      } else {
        setMicPermissionState('denied');
        const msg = err?.message || 'Unable to access microphone. Please check your audio input settings.';
        setMicErrorMessage(msg);
        setMicError({
          type: 'other',
          title: 'Microphone Unavailable',
          message: msg,
        });
      }
      return false;
    }
  };

  const stopAudioVisualizer = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  };

  const drawWaveform = () => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const render = () => {
      animationFrameRef.current = requestAnimationFrame(render);
      analyser.getByteFrequencyData(dataArray);

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const totalBars = 24;
      const step = Math.floor(bufferLength / totalBars);
      const barWidth = (canvas.width / totalBars) - 3;

      for (let i = 0; i < totalBars; i++) {
        const val = dataArray[i * step] || 0;
        const normalized = val / 255;
        const minHeight = 4;
        const barHeight = Math.max(minHeight, normalized * canvas.height * 0.95);
        const x = i * (barWidth + 3);
        const y = canvas.height - barHeight;

        // Dynamic emerald-to-teal gradient
        const gradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
        gradient.addColorStop(0, '#059669');
        gradient.addColorStop(0.7, '#10b981');
        gradient.addColorStop(1, '#34d399');

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 3);
        ctx.fill();
      }
    };

    render();
  };

  const toggleRecording = async () => {
    if (isRecording) {
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
      stopAudioVisualizer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    } else {
      const ok = await startAudioVisualizer();
      if (!ok) return;

      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);

      if (recognitionRef.current) {
        try {
          recognitionRef.current.start();
        } catch {}
      }
    }
  };

  const handleCopy = () => {
    if (!transcript) return;
    navigator.clipboard.writeText(transcript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAppend = () => {
    if (!transcript.trim()) return;
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    onAppendToScratchpad(`\n\n[Voice Dictation • ${timestamp}]:\n${transcript}`);
    setAppended(true);
    setTimeout(() => setAppended(false), 2000);
  };

  const handleTogglePlayAudio = () => {
    if (!audioElementRef.current) return;
    if (isPlayingClip) {
      audioElementRef.current.pause();
      setIsPlayingClip(false);
    } else {
      audioElementRef.current.play();
      setIsPlayingClip(true);
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60).toString().padStart(2, '0');
    const secs = (sec % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  return (
    <div className="h-full overflow-y-auto p-8 select-text">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-studio-borderDark">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-studio-emerald shadow-sm">
              <Mic className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Voice Dictation Workspace</span>
                {isRecording && (
                  <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/15 text-rose-500 border border-rose-500/30 animate-pulse">
                    <Radio className="w-3 h-3 animate-spin" />
                    LIVE
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Speech-to-text dictation & local audio clip recording with 1-click export to Scratchpad
              </p>
            </div>
          </div>

          {/* Local OpenWhispr Port Status Box */}
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark text-xs shadow-sm">
            <Server className="w-4 h-4 text-slate-400" />
            <div className="flex flex-col">
              <span className="font-semibold text-slate-800 dark:text-slate-200">OpenWhispr Port :8000</span>
              <span className="text-[10px] text-slate-400">
                {openWhisprStatus === 'connected' ? (
                  <span className="text-emerald-500 font-medium">● Local Server Connected</span>
                ) : (
                  <span className="text-slate-400">● Browser Engine Active</span>
                )}
              </span>
            </div>
            <button
              onClick={() => testOpenWhisprConnection()}
              disabled={isTestingOpenWhispr}
              className="p-1.5 text-slate-400 hover:text-studio-emerald rounded-lg transition-colors cursor-pointer"
              title="Test connection to local OpenWhispr server"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isTestingOpenWhispr ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Mic Error / Hardware Warning Alert (Distinguishes Missing Hardware vs Permission Denied) */}
        {micError && (
          <div
            className={`p-4 rounded-2xl flex items-start gap-3 transition-all ${
              micError.type === 'no-device'
                ? 'bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300'
                : 'bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400'
            }`}
          >
            <AlertCircle
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                micError.type === 'no-device' ? 'text-amber-500' : 'text-rose-500'
              }`}
            />
            <div className="text-xs space-y-1.5 flex-1">
              <p className="font-bold text-sm">{micError.title}</p>
              <p className="leading-relaxed">{micError.message}</p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={toggleRecording}
                  className={`px-3 py-1.5 rounded-xl text-white font-semibold text-xs shadow-sm transition-all ${
                    micError.type === 'no-device'
                      ? 'bg-amber-500 hover:bg-amber-600'
                      : 'bg-rose-500 hover:bg-rose-600'
                  }`}
                >
                  {micError.type === 'no-device' ? 'Plug in Mic & Retry' : 'Retry Microphone Permission'}
                </button>
                <button
                  type="button"
                  onClick={() => setMicError(null)}
                  className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-studio-slateDark hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors"
                >
                  Dismiss (Type in Scratchpad)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Visualizer & Mic Control Card */}
        <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-8 shadow-md flex flex-col items-center justify-center text-center relative overflow-hidden">
          {/* Animated Background Glow during recording */}
          {isRecording && (
            <div className="absolute inset-0 bg-rose-500/5 pointer-events-none animate-pulse" />
          )}

          {/* Real-time Frequency Waveform Bars */}
          <div className="w-full max-w-md h-20 flex items-center justify-center mb-6">
            <canvas ref={canvasRef} width={380} height={70} className="w-full h-full" />
          </div>

          {/* Master Record Button */}
          <button
            onClick={toggleRecording}
            className={`w-20 h-20 rounded-full flex items-center justify-center transition-all shadow-xl cursor-pointer ${
              isRecording
                ? 'bg-rose-500 hover:bg-rose-600 text-white animate-pulse ring-8 ring-rose-500/25'
                : 'bg-studio-emerald hover:bg-studio-emeraldHover text-white ring-8 ring-emerald-500/20'
            }`}
            title={isRecording ? 'Click to Stop Recording' : 'Click to Start Voice Dictation'}
          >
            {isRecording ? <Square className="w-7 h-7 fill-current" /> : <Mic className="w-8 h-8" />}
          </button>

          {/* Status Label */}
          <div className="mt-4 space-y-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center justify-center gap-2">
              {isRecording ? (
                <>
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                  <span>Recording Voice ({formatTimer(recordingSeconds)})</span>
                </>
              ) : (
                <span>Click microphone to start voice dictation & recording</span>
              )}
            </p>
            <p className="text-xs text-slate-400">
              {isRecording
                ? 'Speak clearly into your microphone — auto-captures audio clip and transcript'
                : 'Clean audio level visualization • H.264 / AAC & WebM Audio Capture'}
            </p>
          </div>
        </div>

        {/* Audio Clip Playback Card (appears when an audio clip is recorded) */}
        {recordedAudioUrl && (
          <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-5 shadow-sm flex items-center justify-between gap-4 animate-in fade-in">
            <audio
              ref={audioElementRef}
              src={recordedAudioUrl}
              onEnded={() => setIsPlayingClip(false)}
              className="hidden"
            />
            <div className="flex items-center gap-3">
              <button
                onClick={handleTogglePlayAudio}
                className="w-11 h-11 rounded-2xl bg-studio-emerald hover:bg-studio-emeraldHover text-white flex items-center justify-center shadow-md transition-all cursor-pointer"
                title={isPlayingClip ? 'Pause Audio Clip' : 'Play Audio Clip'}
              >
                {isPlayingClip ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
              </button>
              <div>
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-studio-emerald" />
                  <span>Recorded Audio Clip</span>
                </h4>
                <p className="text-[11px] text-slate-400">
                  Size: {recordedAudioSize} • Ready to download or append to notes
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={recordedAudioUrl}
                download={`akb-voice-clip-${Date.now()}.webm`}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-studio-slateDark hover:bg-slate-200 dark:hover:bg-studio-borderDark text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                title="Download Audio Clip"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save Audio</span>
              </a>
            </div>
          </div>
        )}

        {/* Live Transcript Area */}
        <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-md space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-studio-borderDark">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Live Speech Transcription
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setTranscript('');
                  setInterimText('');
                }}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg transition-colors cursor-pointer"
                title="Clear transcript"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={handleCopy}
                disabled={!transcript}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-studio-slateDark hover:bg-slate-200 dark:hover:bg-studio-borderDark text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-studio-emerald" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                onClick={handleAppend}
                disabled={!transcript}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover text-white text-xs font-medium shadow-sm disabled:opacity-40 transition-colors cursor-pointer"
              >
                {appended ? <Check className="w-3.5 h-3.5" /> : <FilePlus className="w-3.5 h-3.5" />}
                <span>{appended ? 'Appended!' : 'Append to Scratchpad'}</span>
              </button>
            </div>
          </div>

          <textarea
            value={transcript + (interimText ? ` (${interimText})` : '')}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Your spoken words will appear here in real-time as you speak into the microphone, or type directly into this scratchpad..."
            className="w-full min-h-[180px] p-4 text-sm font-sans rounded-2xl bg-slate-50/50 dark:bg-studio-dark/50 border border-slate-200 dark:border-studio-borderDark/60 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-studio-emerald leading-relaxed resize-y"
          />
        </div>
      </div>
    </div>
  );
};
