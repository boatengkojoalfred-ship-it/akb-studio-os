import React, { useState, useEffect, useRef } from 'react';
import { StudioVaultHub, StudioTool } from '../components/StudioVaultHub';
import {
  Boxes,
  ExternalLink,
  Settings,
  Mic,
  Calendar,
  Layers,
  Database,
  Radio,
  Sparkles,
  Maximize2,
  CheckCircle,
  Play,
  Palette,
  Video,
  Brain,
  Film,
  LayoutGrid,
  FileSignature,
  Coins,
  Smartphone,
  Terminal,
  AlertCircle,
  Loader2,
  Download,
  Search,
  MessageCircle,
  FileText,
  Send,
  Globe,
  Phone,
  PhoneOff,
  ArrowLeft,
  Home,
  Power,
  Camera,
  Volume2,
  VolumeX,
  Unplug,
  Minimize2,
  Sun,
  PenTool,
} from 'lucide-react';
import { AppSettings } from '../types';

interface OpenSourceHubProps {
  settings: AppSettings;
  onOpenApp: (appId: string, url: string, title: string) => void;
  onOpenSettings: () => void;
  onOpenDictation: () => void;
}

type ScrcpyStatus = 'idle' | 'checking' | 'available' | 'missing' | 'launching' | 'installing';
type ScrcpyAudioMode = 'output' | 'voice-call' | 'mute';

const audioModeLabels: Record<ScrcpyAudioMode, string> = {
  output: 'App & Ringtone Audio',
  'voice-call': 'Voice Call Audio',
  mute: 'Mute',
};

export const OpenSourceHub: React.FC<OpenSourceHubProps> = ({
  settings,
  onOpenApp,
  onOpenSettings,
  onOpenDictation,
}) => {
  const [scrcpyStatus, setScrcpyStatus] = useState<ScrcpyStatus>('idle');
  const [scrcpyMsg, setScrcpyMsg] = useState('');
  const [scrcpyAudioMode, setScrcpyAudioMode] = useState<ScrcpyAudioMode>('output');
  const [scrcpyDocked, setScrcpyDocked] = useState(true);
  const [scrcpyBorderless, setScrcpyBorderless] = useState(false);
  const [scrcpyRemoteNote, setScrcpyRemoteNote] = useState('');
  const [scrcpyFallback, setScrcpyFallback] = useState(false);
  const [deviceRes, setDeviceRes] = useState({ width: 1080, height: 2460 });
  const [mirrorError, setMirrorError] = useState('');
  const [mirrorOffset, setMirrorOffset] = useState({ x: 0, y: 0 });
  const [ghReleaseQuery, setGhReleaseQuery] = useState('komi-store/komi-store');
  const [ghReleaseLoading, setGhReleaseLoading] = useState(false);
  const [ghReleaseNote, setGhReleaseNote] = useState('');
  const [ghReleaseItems, setGhReleaseItems] = useState<Array<{ repo: string; tag: string; name: string; publishedAt: string; htmlUrl: string; assets: Array<{ name: string; size: number; downloadUrl: string }> }>>([]);
  const [ghInstallingAsset, setGhInstallingAsset] = useState<string | null>(null);

  const handleGhReleaseSearch = async (overrideQ?: string) => {
    const q = (overrideQ ?? ghReleaseQuery).trim();
    if (!q || !window.akbStudio?.githubReleaseSearch) return;
    setGhReleaseLoading(true);
    setGhReleaseNote('');
    const res = await window.akbStudio.githubReleaseSearch(q);
    setGhReleaseLoading(false);
    setGhReleaseItems(res.items || []);
    if (res.message) setGhReleaseNote(res.message);
  };

  const handleInstallApkToPhone = async (asset: { name: string; downloadUrl: string }) => {
    if (!window.akbStudio?.githubReleaseInstallApk) return;
    setGhInstallingAsset(asset.name);
    setGhReleaseNote(`Downloading & pushing ${asset.name} to TECNO CH9 via ADB...`);
    const res = await window.akbStudio.githubReleaseInstallApk({ downloadUrl: asset.downloadUrl, filename: asset.name });
    setGhInstallingAsset(null);
    setGhReleaseNote(res.message);
  };
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; ox: number; oy: number } | null>(null);
  const mirrorStageActive = scrcpyStatus === 'launching' || scrcpyStatus === 'available';

  const getViewportBounds = () => {
    const el = viewportRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 120 || r.height < 120) return null;
    const phoneH = Math.min(510, Math.max(360, Math.floor(r.height - 24)));
    const phoneW = Math.max(120, Math.round(phoneH * (9 / 20.5)));
    const chromeH = Math.max(0, window.outerHeight - window.innerHeight);
    return {
      x: Math.round(window.screenX + r.left + (r.width - phoneW) / 2 + mirrorOffset.x),
      y: Math.round(window.screenY + chromeH + r.top + 12 + mirrorOffset.y),
      width: phoneW,
      height: phoneH,
    };
  };

  useEffect(() => {
    if (!window.akbStudio?.onAndroidMirrorError) return;
    return window.akbStudio.onAndroidMirrorError((msg) => setMirrorError(msg || ''));
  }, []);

  useEffect(() => {
    window.akbStudio?.androidMirrorSetActive?.(mirrorStageActive);
    return () => { if (mirrorStageActive) window.akbStudio?.androidMirrorSetActive?.(false); };
  }, [mirrorStageActive]);

  useEffect(() => {
    if (!mirrorStageActive) { window.akbStudio?.reportScrcpyViewport?.(null); return; }
    const report = () => { const b = getViewportBounds(); if (b) window.akbStudio?.reportScrcpyViewport?.(b); };
    report();
    const t = window.setInterval(report, 1000);
    window.addEventListener('resize', report);
    return () => { window.clearInterval(t); window.removeEventListener('resize', report); window.akbStudio?.reportScrcpyViewport?.(null); };
  }, [mirrorStageActive, mirrorOffset.x, mirrorOffset.y]);

  useEffect(() => {
    if (!window.akbStudio || typeof window.akbStudio.onScrcpyStatusUpdated !== 'function') return;
    return window.akbStudio.onScrcpyStatusUpdated((data) => {
      setScrcpyRemoteNote(data.note);
      setScrcpyFallback(Boolean(data.fallback));
      setScrcpyAudioMode(data.mode || 'output');
    });
  }, []);

  useEffect(() => {
    if (!mirrorStageActive) return;
    void window.akbStudio?.androidMirrorInfo?.().then((info) => {
      if (info?.width && info?.height) setDeviceRes(info);
    });
    const unsubErr = window.akbStudio?.onAndroidMirrorError?.((message) => setMirrorError(message || ''));
    return () => { unsubErr?.(); };
  }, [mirrorStageActive]);

  const endpoints = (settings.openSourceEndpoints || {}) as Record<string, string | undefined>;
  const [localToolStatus, setLocalToolStatus] = useState<Record<string, boolean>>({});
  const probeIds = ['httpsms', 'postiz', 'nocodb', 'open-webui', 'librechat'];

  useEffect(() => {
    let cancelled = false;
    const probe = async () => {
      const entries = await Promise.all(probeIds.map(async (id) => {
        const url = endpoints[id] || (id === 'httpsms' ? 'http://localhost:8080' : undefined);
        if (!url || !window.akbStudio?.probeStudioUrl) return [id, false] as const;
        try { const r = await window.akbStudio.probeStudioUrl(url); return [id, Boolean(r.active)] as const; }
        catch { return [id, false] as const; }
      }));
      if (!cancelled) setLocalToolStatus(Object.fromEntries(entries));
    };
    void probe();
    const t = setInterval(probe, 5000);
    return () => { cancelled = true; clearInterval(t); };
  }, [settings.openSourceEndpoints]);

  // ── Curated self-hosted tools ─────────────────────────────────────────────
  const tools = [
    {
      id: 'postiz',
      name: 'Postiz',
      category: 'Social Scheduler',
      description: 'Open-source social media management and autonomous scheduling tool for Instagram, TikTok & YouTube.',
      url: endpoints.postiz || 'http://localhost:3000',
      docsUrl: 'https://docs.postiz.com',
      hostedUrl: 'https://platform.postiz.com',
      hostedLabel: 'Hosted Cloud',
      icon: Calendar,
      color: '#f97316',
      badge: 'Social Media',
      kind: 'web' as const,
    },
    {
      id: 'openwhispr',
      name: 'OpenWhispr',
      category: 'Voice Dictation',
      description: 'Local AI speech-to-text dictation model for rapid scriptwriting, shoot notes, and prompt drafting.',
      url: endpoints.openwhispr || 'http://localhost:8000',
      hostedUrl: '',
      icon: Mic,
      color: '#10b981',
      badge: 'Voice AI',
      kind: 'native' as const,
      hasBuiltin: true,
    },
    {
      id: 'appflowy',
      name: 'AppFlowy',
      category: 'Docs & Wikis',
      description: 'Privacy-first, open-source Notion alternative for production wikis, shoot briefs, and project timelines.',
      url: endpoints.appflowy || 'http://localhost:8080',
      hostedUrl: '',
      icon: Layers,
      color: '#3b82f6',
      badge: 'Knowledge Base',
      kind: 'native' as const,
    },
    {
      id: 'nocodb',
      name: 'NocoDB',
      category: 'Client & Shoot Tracker',
      description: 'Airtable alternative turning any database into an interactive smart spreadsheet for creative shoots & invoices.',
      url: endpoints.nocodb || 'http://localhost:8082',
      docsUrl: 'https://docs.nocodb.com',
      hostedUrl: 'https://app.nocodb.com',
      hostedLabel: 'Hosted Cloud',
      icon: Database,
      color: '#8b5cf6',
      badge: 'Client CRM',
      kind: 'web' as const,
    },
    {
      id: 'voicestudio',
      name: 'VoiceStudio',
      category: 'Audio & Voice Synthesis',
      description: 'Open-source audio and AI voice generator for video voiceovers, character voices, and podcasts.',
      url: endpoints.voicestudio || 'http://localhost:7860',
      hostedUrl: '',
      icon: Radio,
      color: '#ec4899',
      badge: 'Audio Gen',
      kind: 'native' as const,
    },
    {
      id: 'openGenerativeAi',
      name: 'Open-Generative-AI',
      category: 'AI Image & Video Models',
      description: '600+ AI image & video diffusion models — Stable Diffusion XL, FLUX, Wan 2.1, HunyuanVideo, and more. Runs fully offline on your hardware.',
      url: endpoints.openGenerativeAi || 'http://localhost:5000',
      hostedUrl: 'https://aistudio.google.com',
      hostedLabel: 'Hosted AI',
      icon: Sparkles,
      color: '#06b6d4',
      badge: '600+ AI Models',
      kind: 'web' as const,
    },
    {
      id: 'seedvr2',
      name: 'SeedVR2',
      category: 'Video & Photo Upscaler',
      description: 'High-resolution AI upscaler and enhancer for 4K video frames, client headshots, and archival assets.',
      url: endpoints.seedvr2 || 'http://localhost:7865',
      hostedUrl: '',
      icon: Maximize2,
      color: '#eab308',
      badge: 'Visual Upscaling',
      kind: 'web' as const,
    },
    {
      id: 'cap',
      name: 'Cap',
      category: 'Screen Recorder & Editor',
      description: 'Open-source screen recorder and timeline editor with transcript editing, captions, and social exports.',
      url: '',
      hostedUrl: '',
      icon: Video,
      color: '#a855f7',
      badge: 'Recorder',
      kind: 'native' as const,
    },
    {
      id: 'handy',
      name: 'Handy',
      category: 'Voice Dictation',
      description: 'Private push-to-talk dictation that transcribes locally and pastes into any text field.',
      url: '',
      hostedUrl: '',
      icon: Mic,
      color: '#14b8a6',
      badge: 'Dictation',
      kind: 'native' as const,
    },
    {
      id: 'localsend',
      name: 'LocalSend',
      category: 'Local File Transfer',
      description: 'AirDrop-style local file sharing across devices without cloud upload or internet access.',
      url: '',
      hostedUrl: '',
      icon: Send,
      color: '#0ea5e9',
      badge: 'File Transfer',
      kind: 'native' as const,
    },
    {
      id: 'open-webui',
      name: 'Open WebUI',
      category: 'Local AI Workspace',
      description: 'Self-hosted interface for Ollama and OpenAI-compatible models with chat, RAG, and tools.',
      url: endpoints.openWebui || 'http://localhost:3001',
      docsUrl: 'https://docs.openwebui.com',
      hostedUrl: '',
      icon: Globe,
      color: '#f59e0b',
      badge: 'Local LLM',
      kind: 'web' as const,
    },
    {
      id: 'librechat',
      name: 'LibreChat',
      category: 'Multi-Model Chat',
      description: 'Self-hosted chat workspace that unifies OpenAI, Anthropic, local models, agents, and plugins.',
      url: endpoints.librechat || 'http://localhost:3002',
      docsUrl: 'https://www.librechat.ai/docs',
      hostedUrl: '',
      icon: MessageCircle,
      color: '#22c55e',
      badge: 'AI Chat',
      kind: 'web' as const,
    },
    {
      id: 'open-notebook',
      name: 'Open Notebook',
      category: 'Research & Notes',
      description: 'Privacy-focused NotebookLM alternative with multi-model chat, sources, search, and podcasts.',
      url: endpoints.openNotebook || 'http://localhost:8502',
      hostedUrl: '',
      icon: FileText,
      color: '#6366f1',
      badge: 'Research',
      kind: 'web' as const,
    },
    {
      id: 'vane',
      name: 'Vane',
      category: 'Private AI Search',
      description: 'Self-hosted AI answering engine with cited web search and local or cloud model support.',
      url: endpoints.vane || 'http://localhost:3000',
      hostedUrl: '',
      icon: Search,
      color: '#ef4444',
      badge: 'AI Search',
      kind: 'web' as const,
    },
  ];

  // ── Curated web tools (open in Studio tab) ───────────────────────────────
  const curatedTools = [
    {
      id: 'kdenlive',
      name: 'Kdenlive',
      category: 'Pro Video NLE',
      description: 'Premiere Pro-grade multi-track timeline editing, effects, keyframes, and export. Launches natively on macOS.',
      url: '/Applications/kdenlive.app',
      icon: Film,
      color: '#5271ff',
      badge: 'Native NLE',
      launchMode: 'native' as const,
      nativeApp: 'kdenlive',
    },
    {
      id: 'openshot',
      name: 'OpenShot',
      category: 'Timeline Video Editor',
      description: 'CapCut-style multi-track timeline editor for fast cuts, titles, and social exports. Launches natively on macOS.',
      url: '/Applications/OpenShot Video Editor.app',
      icon: Video,
      color: '#2f9cf2',
      badge: 'Native Editor',
      launchMode: 'native' as const,
      nativeApp: 'OpenShot Video Editor',
    },
    {
      id: 'openreel-video',
      name: 'OpenReel Video',
      category: 'Browser Pro Editor',
      description: 'Multi-track browser editor with keyframes, color wheels, LUTs, and 4K export inside an AKB Studio tab.',
      url: 'https://openreel-3pq.pages.dev/editor',
      icon: Film,
      color: '#ff6b35',
      badge: '4K Web Editor',
    },
    {
      id: 'artcraft-studio',
      name: 'ArtCraft Studio',
      category: 'ArtCraft Creative Suite',
      description: 'Open-source AI image/video compositing & 3D mesh studio in an AKB Studio tab.',
      url: 'https://app.getartcraft.com',
      icon: Sparkles,
      color: '#E879F9',
      badge: 'AI Studio',
    },
    ...([
      ['photocraft', 'PhotoCraft', 'Image Editor', Palette, '#38BDF8'],
      ['vectorcraft', 'VectorCraft', 'Vector Illustration', PenTool, '#F59E0B'],
      ['filmcraft', 'FilmCraft', 'Video Editor', Film, '#EF4444'],
      ['lightcraft', 'LightCraft', 'Photo Library & RAW Developer', Camera, '#F97316'],
      ['pdfcraft', 'PdfCraft', 'PDF Workbench', FileText, '#DC2626'],
      ['effectcraft', 'EffectCraft', 'Motion Graphics & VFX', Sparkles, '#A855F7'],
      ['anicraft', 'AniCraft', '2D Vector Animation', Play, '#22C55E'],
      ['designcraft', 'DesignCraft', 'Page Layout & Publishing', LayoutGrid, '#06B6D4'],
      ['figcraft', 'FigCraft', 'Interface Design', Boxes, '#6366F1'],
      ['texturecraft', 'TextureCraft', '3D Texture Painting', Layers, '#84CC16'],
      ['materialcraft', 'MaterialCraft', 'Procedural Materials', Database, '#14B8A6'],
      ['soundcraft', 'SoundCraft', 'Digital Audio Workstation', Radio, '#F43F5E'],
      ['wordcraft', 'WordCraft', 'Word Processing', FileText, '#3B82F6'],
      ['deckcraft', 'DeckCraft', 'Presentations & Slide Shows', LayoutGrid, '#EAB308'],
      ['cadcraft', 'CADCraft', 'CAD & Drafting', Settings, '#64748B'],
      ['gridcraft', 'GridCraft', 'Spreadsheets & Data Analysis', Database, '#10B981'],
      ['craft-anything', 'Craft Anything', 'Software Exploration & Creation', Sparkles, '#EC4899'],
    ] as const).map(([slug, name, badge, icon, color]) => ({
      id: slug,
      name,
      category: 'ArtCraft Creative Suite',
      description: `${badge}. Launches installed Mac app or opens its ArtCraft download page in AKB Studio.`,
      url: `https://getartcraft.com/apps/${slug}`,
      icon,
      color,
      badge: 'Requires ArtCraft Launcher (macOS)',
      nativeApp: name,
      fallbackUrl: `https://getartcraft.com/apps/${slug}`,
    })),
    {
      id: 'photopea',
      name: 'Photopea',
      category: 'Graphic Design Studio',
      description: 'Free browser-based Photoshop alternative for layered image editing, retouching, and export — zero install.',
      url: 'https://www.photopea.com',
      icon: Palette,
      color: '#a855f7',
      badge: 'Design',
    },
    {
      id: 'excalidraw',
      name: 'Excalidraw',
      category: 'Whiteboard & Sketching',
      description: 'Hand-drawn style infinite canvas for wireframes, storyboards, flowcharts, and quick visual ideas.',
      url: 'https://excalidraw.com',
      icon: Layers,
      color: '#6965db',
      badge: 'Whiteboard',
    },
    {
      id: 'ashna-ai',
      name: 'Ashna AI',
      category: 'AI Creative Studio',
      description: 'AI creative workspace for drafting scripts, generating visuals, and brainstorming campaign concepts.',
      url: 'https://app.ashna.ai',
      icon: Sparkles,
      color: '#10b981',
      badge: 'AI Studio',
    },
    {
      id: 'autoclip',
      name: 'AutoClip',
      category: 'Automated Video Clipping',
      description: 'Automatically detects and cuts short-form clips from long videos, with captions and social-ready exports.',
      url: 'https://github.com/zhouxiaoka/autoclip',
      icon: Film,
      color: '#ef4444',
      badge: 'Auto Clips',
    },
    {
      id: 'open-seo',
      name: 'OpenSEO',
      category: 'SEO & Analytics',
      description: 'Open-source SEO toolkit for site audits, keyword research, and tracking search rankings.',
      url: 'https://github.com/every-app/open-seo',
      icon: Search,
      color: '#f59e0b',
      badge: 'SEO',
    },
    {
      id: 'httpsms',
      name: 'httpSMS',
      category: 'SMS Gateway',
      description: 'Self-hosted SMS gateway with a simple HTTP API for sending texts and OTPs from your studio.',
      url: 'http://localhost:8080',
      docsUrl: 'https://docs.httpsms.com',
      icon: MessageCircle,
      color: '#8b5cf6',
      badge: 'SMS Gateway',
      kind: 'web' as const,
    },
    {
      id: 'opencut',
      name: 'OpenCut',
      category: 'Browser Video Editor',
      description: 'Open-source browser-first video editor with timeline cuts, text overlays, effects, and subtitle export.',
      url: 'https://opencut.app/editor',
      icon: Video,
      color: '#ef4444',
      badge: 'Video Editor',
    },
    {
      id: 'open-generative-ai-web',
      name: 'Open-Generative-AI',
      category: 'Web AI Portal',
      description: '600+ curated AI image, video, and audio generation models available through a unified free-access portal.',
      url: 'https://github.com/anil-matcha/open-generative-ai',
      icon: Brain,
      color: '#06b6d4',
      badge: '600+ Models',
    },
    {
      id: 'hyperframes',
      name: 'HyperFrames',
      category: 'HTML-to-MP4 Renderer',
      description: 'Render pixel-perfect HTML/CSS animations and React components straight to MP4 or GIF without a browser.',
      url: 'https://hyperframes.heygen.com',
      icon: Film,
      color: '#f59e0b',
      badge: 'Video Render',
    },
    {
      id: 'affine',
      name: 'AFFiNE',
      category: 'Docs + Whiteboard + Kanban',
      description: 'Privacy-first open-source workspace combining rich docs, infinite whiteboards, and Kanban project boards in one app.',
      url: 'https://app.affine.pro',
      icon: LayoutGrid,
      color: '#3b82f6',
      badge: 'Workspace',
    },
    {
      id: 'signudoc',
      name: 'SignuDoc',
      category: 'PDF Signing',
      description: 'Free open-source PDF signing tool — drag-and-drop signatures, initials, text fields, and legally-binding exports.',
      url: 'https://github.com/NYLLON-SOFTWARE/SignuDoc',
      icon: FileSignature,
      color: '#10b981',
      badge: 'PDF Signing',
    },
    {
      id: 'omniroute',
      name: 'OmniRoute',
      category: 'Free AI Token Pool',
      description: 'Unified AI routing layer with free token pool across GPT-4, Claude, Gemini, and Mistral — zero API key needed.',
      url: 'https://github.com/search?q=omniroute+token+pool',
      icon: Coins,
      color: '#f97316',
      badge: 'AI Router',
    },
    {
      id: 'nectarlink',
      name: 'NectarLink',
      category: 'Phone-to-PC Sync',
      description: 'Wireless file transfer, clipboard sync, and notification mirroring between your phone and AKB Studio over local WiFi.',
      url: 'https://github.com/thtbee/nectarlink',
      icon: Smartphone,
      color: '#8b5cf6',
      badge: 'Device Sync',
    },
  ];

  // ── scrcpy handler ────────────────────────────────────────────────────────
  const handleScrcpy = async () => {
    if (scrcpyStatus === 'launching' || scrcpyStatus === 'installing') return;
    setScrcpyStatus('checking');
    setScrcpyMsg('Checking for scrcpy…');
    try {
      if (window.akbStudio?.checkScrcpy) {
        const result = await window.akbStudio.checkScrcpy();
        if (!result.installed) {
          setScrcpyStatus('missing');
          setScrcpyMsg('scrcpy not found. Click "Install via Homebrew" to install it.');
          return;
        }
        setScrcpyStatus('launching');
        setScrcpyDocked(true);
        setScrcpyMsg('Docking Android mirror in viewport…');
        viewportRef.current?.scrollIntoView({ behavior: 'instant', block: 'center' } as any);
        await new Promise<void>((r) => requestAnimationFrame(() => r()));
        await new Promise<void>((r) => setTimeout(r, 150));
        const bounds = getViewportBounds();
        if (bounds) window.akbStudio.reportScrcpyViewport?.(bounds);
        const launched = await window.akbStudio.launchScrcpy?.({ audioMode: scrcpyAudioMode, docked: scrcpyBorderless, viewportBounds: bounds, borderless: scrcpyBorderless });
        if (launched?.launched || (launched as any)?.started) {
          setScrcpyStatus('available');
          setScrcpyBorderless((launched as any)?.borderless ?? scrcpyBorderless);
          setScrcpyDocked(((launched as any)?.borderless ?? scrcpyBorderless));
          setScrcpyMsg(launched?.message || 'Android mirror docked in AKB Studio.');
        } else {
          setScrcpyStatus('missing');
          setScrcpyMsg(launched?.message || 'Could not launch scrcpy.');
        }
      } else {
        setScrcpyStatus('missing');
        setScrcpyMsg('scrcpy not found on this machine.');
      }
    } catch (err: any) {
      setScrcpyStatus('missing');
      setScrcpyMsg(`Error: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleAudioMode = async (mode: ScrcpyAudioMode) => {
    setScrcpyAudioMode(mode);
    setScrcpyFallback(false);
    if (scrcpyStatus !== 'available' || !window.akbStudio?.launchScrcpy) return;
    const result = await window.akbStudio.launchScrcpy({ audioMode: mode, docked: scrcpyBorderless, borderless: scrcpyBorderless, viewportBounds: getViewportBounds() });
    setScrcpyBorderless(result.borderless ?? scrcpyBorderless);
    setScrcpyDocked(result.docked ?? (result.borderless ?? scrcpyBorderless));
    setScrcpyMsg(result.message || `${audioModeLabels[mode]} selected.`);
  };

  // Canvas handles input directly via pointer events.

  const handleScrcpyControl = async (action: string) => {
    if (!window.akbStudio?.scrcpyControl) return;
    const result = await window.akbStudio.scrcpyControl(action);
    if (result.message) setScrcpyRemoteNote(result.message);
  };

  const handleDisconnect = async () => {
    await window.akbStudio?.stopScrcpy?.();
    setScrcpyStatus('idle');
    setScrcpyMsg('Android mirror disconnected.');
    setScrcpyRemoteNote('');
    setScrcpyFallback(false);
    setMirrorError('');
  };

  const handleInstallScrcpy = async () => {
    setScrcpyStatus('installing');
    setScrcpyMsg('Installing scrcpy via Homebrew… (this may take a minute)');
    try {
      if (window.akbStudio && typeof (window.akbStudio as any).installScrcpy === 'function') {
        await (window.akbStudio as any).installScrcpy();
        setScrcpyStatus('available');
        setScrcpyMsg('scrcpy installed ✓ — click Mirror Android to launch');
      } else {
        setScrcpyStatus('missing');
        setScrcpyMsg('Install manually: brew install scrcpy');
      }
    } catch (err: any) {
      setScrcpyStatus('missing');
      setScrcpyMsg(`Install failed: ${err?.message || 'Run: brew install scrcpy'}`);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="h-full overflow-y-auto p-8 select-text">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-studio-borderDark">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 dark:bg-cyan-500/20 flex items-center justify-center text-cyan-400">
              <Boxes className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Open-Source Studio Hub</h2>
              <p className="text-xs text-slate-400">
                Self-hosted powerhouses + curated web tools · all open natively in AKB Studio
              </p>
            </div>
          </div>

          <button
            onClick={onOpenSettings}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-studio-slateDark hover:bg-slate-200 dark:hover:bg-studio-borderDark text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Settings className="w-4 h-4" />
            <span>Configure Ports / URLs</span>
          </button>
        </div>

        {/* ── Android Mirror (scrcpy) Action Card ── */}
        <div className="rounded-3xl border-2 border-dashed border-studio-emerald/40 dark:border-studio-emerald/30 bg-studio-emerald/5 dark:bg-studio-emerald/5 p-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-studio-emerald/15 flex items-center justify-center shrink-0">
              <Smartphone className="w-7 h-7 text-studio-emerald" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Mirror Android</h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-studio-emerald/15 text-studio-emerald border border-studio-emerald/30">scrcpy</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-3">
                Stream and control your Android phone or tablet directly inside AKB Studio over USB or Wi-Fi.
                Plug in your device, enable USB debugging, then click <strong>Mirror Android</strong>.
              </p>

              {/* Status message */}
              {scrcpyMsg && (
                <div className={`flex items-center gap-2 text-xs mb-3 px-3 py-2 rounded-xl ${
                  scrcpyStatus === 'available' ? 'bg-studio-emerald/10 text-studio-emerald' :
                  scrcpyStatus === 'missing' ? 'bg-amber-500/10 text-amber-500' :
                  'bg-slate-100 dark:bg-studio-slateDark text-slate-500 dark:text-slate-400'
                }`}>
                  {(scrcpyStatus === 'checking' || scrcpyStatus === 'launching' || scrcpyStatus === 'installing') && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  )}
                  {scrcpyStatus === 'available' && <CheckCircle className="w-3.5 h-3.5 shrink-0" />}
                  {scrcpyStatus === 'missing' && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                  <span>{scrcpyMsg}</span>
                </div>
              )}

              <div className="flex items-center gap-3 flex-wrap">
                {/* Main action */}
                <button
                  onClick={handleScrcpy}
                  disabled={scrcpyStatus === 'launching' || scrcpyStatus === 'installing' || scrcpyStatus === 'checking'}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors"
                >
                  {scrcpyStatus === 'checking' || scrcpyStatus === 'launching' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Smartphone className="w-4 h-4" />
                  )}
                  Mirror Android
                </button>

                {/* Install via Homebrew — shown when missing or installing */}
                {(scrcpyStatus === 'missing' || scrcpyStatus === 'installing') && (
                  <button
                    onClick={handleInstallScrcpy}
                    disabled={scrcpyStatus === 'installing'}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-500 text-xs font-semibold transition-colors"
                  >
                    {scrcpyStatus === 'installing' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    Install via Homebrew
                  </button>
                )}

                {/* Terminal hint */}
                <span className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500 font-mono">
                  <Terminal className="w-3 h-3" />
                  brew install scrcpy
                </span>
              </div>
            </div>
          </div>
        </div>

          <section className="rounded-3xl border border-studio-emerald/35 bg-white/70 dark:bg-studio-cardDark/60 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-studio-emerald" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Embedded Android Viewport</h3>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Native scrcpy is spawned at exact viewport coordinates. No Accessibility permission required.</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={async () => { const next = !scrcpyBorderless; setScrcpyBorderless(next); setScrcpyDocked(next); const r = await window.akbStudio?.launchScrcpy?.({ audioMode: scrcpyAudioMode, docked: next, borderless: next, viewportBounds: getViewportBounds() }); if (r?.message) setScrcpyRemoteNote(r.message); }} className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-studio-slateDark text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-studio-borderDark">{scrcpyBorderless ? 'Movable Window (Title Bar)' : 'Docked (Borderless)'}</button>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">{mirrorStageActive ? (scrcpyBorderless ? 'DOCKED' : 'MOVABLE') : 'READY'}</span>
              </div>
            </div>
            <div className="flex flex-col md:flex-row gap-4">
              <div
                ref={viewportRef}
                data-akb-scrcpy-viewport="true"
                className="flex-1 min-w-0 min-h-[540px] bg-[#0c1218] rounded-2xl border border-slate-700/60 relative flex flex-col overflow-hidden"
              >
                {mirrorStageActive && (
                  <div
                    className="h-8 shrink-0 bg-slate-900/90 border-b border-slate-700/60 flex items-center justify-between px-3 cursor-move select-none"
                    onMouseDown={(e) => { dragRef.current = { startX: e.clientX, startY: e.clientY, ox: mirrorOffset.x, oy: mirrorOffset.y }; }}
                    onMouseMove={(e) => { if (!dragRef.current) return; setMirrorOffset({ x: dragRef.current.ox + (e.clientX - dragRef.current.startX), y: dragRef.current.oy + (e.clientY - dragRef.current.startY) }); }}
                    onMouseUp={async (e) => {
                      if (!dragRef.current) return;
                      const nx = dragRef.current.ox + (e.clientX - dragRef.current.startX);
                      const ny = dragRef.current.oy + (e.clientY - dragRef.current.startY);
                      dragRef.current = null;
                      setMirrorOffset({ x: nx, y: ny });
                      const b = getViewportBounds();
                      if (b) {
                        const r = await window.akbStudio?.launchScrcpy?.({
                          audioMode: scrcpyAudioMode,
                          docked: false,
                          borderless: scrcpyBorderless,
                          viewportBounds: { ...b, x: Math.round(b.x + nx), y: Math.round(b.y + ny) }
                        });
                        if (r?.message) setScrcpyRemoteNote(r.message);
                      }
                    }}
                    onMouseLeave={() => { dragRef.current = null; }}
                  >
                    <span className="text-[10px] font-semibold text-slate-300">⠿ Drag Mirror Position</span>
                    <button onClick={async (e) => { e.stopPropagation(); setScrcpyBorderless(false); setScrcpyDocked(false); const r = await window.akbStudio?.launchScrcpy?.({ audioMode: scrcpyAudioMode, docked: false, borderless: false, viewportBounds: getViewportBounds() }); if (r?.message) setScrcpyRemoteNote(r.message); }} className="text-[10px] px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200">Movable Title Bar</button>
                  </div>
                )}
                <div className="flex-1 relative flex items-center justify-center">
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-400 px-6 text-center pointer-events-none">
                    <Smartphone className="w-10 h-10 text-studio-emerald/70" />
                    <span className="text-xs font-semibold text-slate-300">Native scrcpy mirror docks here</span>
                    <span className="text-[11px] text-slate-500 max-w-md">Drag bar repositions borderless mirror. Snap re-docks. Movable opens native title bar.</span>
                    {mirrorError && <span className="text-[11px] text-rose-400 max-w-md">{mirrorError}</span>}
                  </div>
                </div>
              </div>
              <aside className="w-full md:w-[220px] shrink-0 rounded-2xl border border-slate-200 dark:border-studio-borderDark bg-white/95 dark:bg-studio-dark/95 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <Smartphone className="w-4 h-4 text-studio-emerald" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">Android Controls</span>
                </div>
                {(scrcpyRemoteNote || scrcpyMsg) && (
                  <div className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400 mb-2">
                    {scrcpyFallback ? scrcpyRemoteNote || 'Audio source fell back automatically.' : scrcpyRemoteNote || scrcpyMsg}
                  </div>
                )}
                <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
                  Audio Source
                </label>
                <div className="relative mb-2">
                  {scrcpyAudioMode === 'mute' ? <VolumeX className="w-3.5 h-3.5 absolute left-2 top-2 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 absolute left-2 top-2 text-studio-emerald" />}
                  <select
                    value={scrcpyAudioMode}
                    onChange={(event) => void handleAudioMode(event.target.value as ScrcpyAudioMode)}
                    className="w-full appearance-none bg-slate-100 dark:bg-studio-slateDark text-[11px] text-slate-800 dark:text-slate-100 rounded-lg pl-7 pr-2 py-1.5 outline-none border border-slate-200 dark:border-studio-borderDark"
                  >
                    <option value="output">App & Ringtone Audio</option>
                    <option value="voice-call">Voice Call Audio</option>
                    <option value="mute">Mute</option>
                  </select>
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mb-2">Native scrcpy window docks at exact viewport coords. Use controls below or interact directly in mirror.</div>
                {mirrorError && <div className="text-[10px] text-rose-400 mb-2">{mirrorError}</div>}
                <div className="grid grid-cols-2 gap-1.5">
                  <button onClick={() => void handleScrcpyControl('answer')} className="flex items-center justify-center gap-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 py-1.5 text-[10px] font-semibold"><Phone className="w-3 h-3" /> Answer</button>
                  <button onClick={() => void handleScrcpyControl('end')} className="flex items-center justify-center gap-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 py-1.5 text-[10px] font-semibold"><PhoneOff className="w-3 h-3" /> End Call</button>
                  <button onClick={() => void handleScrcpyControl('back')} className="flex items-center justify-center gap-1 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 py-1.5 text-[10px] font-semibold"><ArrowLeft className="w-3 h-3" /> Back</button>
                  <button onClick={() => void handleScrcpyControl('home')} className="flex items-center justify-center gap-1 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 py-1.5 text-[10px] font-semibold"><Home className="w-3 h-3" /> Home</button>
                  <button onClick={() => void handleScrcpyControl('recents')} className="flex items-center justify-center gap-1 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 py-1.5 text-[10px] font-semibold"><LayoutGrid className="w-3 h-3" /> Recents</button>
                  <button onClick={() => void handleScrcpyControl('screen-off')} className="flex items-center justify-center gap-1 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 py-1.5 text-[10px] font-semibold"><Power className="w-3 h-3" /> Screen Off</button>
                  <button onClick={() => void handleScrcpyControl('wake')} className="flex items-center justify-center gap-1 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-500 py-1.5 text-[10px] font-semibold"><Sun className="w-3 h-3" /> Wake</button>
                  <button onClick={() => void handleScrcpyControl('screenshot')} className="flex items-center justify-center gap-1 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 py-1.5 text-[10px] font-semibold"><Camera className="w-3 h-3" /> Shot</button>
                  <button onClick={async () => { setMirrorOffset({x:0,y:0}); setScrcpyBorderless(true); setScrcpyDocked(true); const r = await window.akbStudio?.scrcpySnapViewport?.({ borderless: true }); setScrcpyRemoteNote(r?.hint || 'Snapped to viewport.'); }} className="flex items-center justify-center gap-1 rounded-lg bg-studio-emerald/15 hover:bg-studio-emerald/25 text-studio-emerald py-1.5 text-[10px] font-semibold"><Maximize2 className="w-3 h-3" /> Snap</button>
                  <button onClick={async () => { const next = !scrcpyBorderless; setScrcpyBorderless(next); setScrcpyDocked(next); const r = await window.akbStudio?.launchScrcpy?.({ audioMode: scrcpyAudioMode, docked: next, borderless: next, viewportBounds: getViewportBounds() }); if (r?.message) setScrcpyRemoteNote(r.message); }} className="flex items-center justify-center gap-1 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 py-1.5 text-[10px] font-semibold">{scrcpyBorderless ? 'Movable' : 'Docked'}</button>
                  <button onClick={() => void handleDisconnect()} className="col-span-2 flex items-center justify-center gap-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 py-1.5 text-[10px] font-semibold"><Unplug className="w-3 h-3" /> Disconnect</button>
                </div>
                <input
                  type="text"
                  placeholder="Type to phone…"
                  className="mt-2 w-full bg-slate-100 dark:bg-studio-slateDark text-[11px] text-slate-800 dark:text-slate-100 rounded-lg px-2 py-1.5 outline-none border border-slate-200 dark:border-studio-borderDark"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const value = (e.target as HTMLInputElement).value;
                      if (value) { void window.akbStudio?.androidMirrorText?.(value); (e.target as HTMLInputElement).value = ''; }
                    }
                  }}
                />
              </aside>
            </div>
          </section>

        {/* ── Curated Web Tools Section ── */}
        <div>
          <div className="flex items-center justify-between mb-4 gap-3">
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
              Curated Web Tools · Open in Studio Tab
            </h3>
            <button onClick={() => onOpenApp('artcraft-launcher', 'https://getartcraft.com/apps', 'ArtCraft Launcher')} className="px-3 py-1.5 rounded-lg bg-studio-emerald/15 text-studio-emerald text-xs font-semibold hover:bg-studio-emerald/25">Download ArtCraft Launcher</button>
          </div>
          
        {/* GitHub Release App Store & 1-Click Wireless ADB APK Installer (Komi Store Engine) */}
        <div className="mb-8 rounded-2xl border border-slate-700/70 bg-slate-900/90 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Download className="w-4 h-4 text-studio-emerald" />
                <span>GitHub Release App Store &amp; Wireless APK Push</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Fetch latest GitHub releases (macOS, Windows, Android APK) and push APKs directly to your connected TECNO CH9 over wireless ADB.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {['komi-store/komi-store', 'Genymobile/scrcpy', 'yt-dlp/yt-dlp'].map((preset) => (
                <button
                  key={preset}
                  onClick={() => { setGhReleaseQuery(preset); void handleGhReleaseSearch(preset); }}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-studio-slateDark hover:bg-studio-emerald/15 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={ghReleaseQuery}
              onChange={(e) => setGhReleaseQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void handleGhReleaseSearch(); }}
              placeholder="Enter owner/repo (e.g. komi-store/komi-store) or search keyword..."
              className="flex-1 bg-slate-100 dark:bg-studio-slateDark text-xs text-slate-900 dark:text-white rounded-xl px-3 py-2 outline-none border border-slate-200 dark:border-studio-borderDark"
            />
            <button
              onClick={() => void handleGhReleaseSearch()}
              disabled={ghReleaseLoading}
              className="px-4 py-2 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {ghReleaseLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              <span>Fetch Releases</span>
            </button>
          </div>

          {ghReleaseNote && (
            <div className="mb-3 text-xs text-studio-emerald bg-studio-emerald/10 border border-studio-emerald/20 rounded-xl px-3 py-2">
              {ghReleaseNote}
            </div>
          )}

          {ghReleaseItems.length > 0 && (
            <div className="space-y-3">
              {ghReleaseItems.map((rel) => (
                <div key={rel.repo + rel.tag} className="rounded-xl border border-slate-200 dark:border-studio-borderDark/70 bg-slate-50/70 dark:bg-studio-slateDark/50 p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{rel.repo}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-studio-emerald/15 text-studio-emerald">{rel.tag}</span>
                    </div>
                    <button
                      onClick={() => onOpenApp(`gh-${rel.repo.replace(/\W+/g, '-')}`, rel.htmlUrl, rel.repo)}
                      className="text-[11px] text-slate-500 hover:text-studio-emerald flex items-center gap-1 cursor-pointer"
                    >
                      <span>Release Page</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {rel.assets.map((asset) => {
                      const isApk = asset.name.toLowerCase().endsWith('.apk');
                      const mb = (asset.size / (1024 * 1024)).toFixed(1);
                      return (
                        <div key={asset.name} className="flex items-center gap-2 rounded-lg bg-white dark:bg-studio-panelDark border border-slate-200 dark:border-studio-borderDark px-2.5 py-1.5 text-[11px]">
                          <span className="font-mono text-slate-700 dark:text-slate-200 truncate max-w-[230px]" title={asset.name}>{asset.name}</span>
                          <span className="text-slate-400">({mb} MB)</span>
                          {isApk ? (
                            <button
                              onClick={() => void handleInstallApkToPhone(asset)}
                              disabled={ghInstallingAsset === asset.name}
                              className="px-2 py-0.5 rounded bg-studio-emerald hover:bg-studio-emeraldHover text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                            >
                              {ghInstallingAsset === asset.name ? <Loader2 className="w-3 h-3 animate-spin" /> : <Smartphone className="w-3 h-3" />}
                              <span>Push to Phone</span>
                            </button>
                          ) : (
                            <a
                              href={asset.downloadUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 font-semibold flex items-center gap-1"
                            >
                              <Download className="w-3 h-3" />
                              <span>Download</span>
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {curatedTools.map((tool) => {
              const Icon = tool.icon;
              return (
                <div
                  key={tool.id}
                  className="group flex flex-col justify-between rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-sm hover:shadow-xl hover:border-studio-emerald dark:hover:border-studio-emerald transition-all"
                >
                  <div>
                    <div className="flex items-start justify-between mb-4">
                      <div
                        className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-md"
                        style={{ backgroundColor: `${tool.color}15`, color: tool.color }}
                      >
                        <Icon className="w-6 h-6" />
                      </div>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-studio-dark text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-studio-borderDark">
                        {tool.badge}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-studio-emerald transition-colors">
                      {tool.name}
                    </h3>
                    <p className="text-xs font-medium text-slate-400 dark:text-slate-500 mb-2">{tool.category}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{tool.description}</p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100 dark:border-studio-borderDark/60 flex items-center justify-between">
                    <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 truncate max-w-[140px]">
                      {tool.url.replace('https://', '')}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onOpenApp(tool.id, (tool as any).fallbackUrl || tool.url, tool.name)}
                        className="text-[10px] font-semibold text-slate-500 hover:text-studio-emerald"
                        title={`Open ${tool.name} in Studio tab`}
                      >Open in Studio</button>
                      <button
                        onClick={async () => {
                          if ((tool as any).nativeApp && window.akbStudio?.launchNativeApp) {
                            const result = await window.akbStudio.launchNativeApp((tool as any).nativeApp);
                            if (result?.success) return;
                          }
                          onOpenApp(tool.id, (tool as any).fallbackUrl || tool.url, tool.name);
                        }}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                        title={(tool as any).nativeApp ? `Launch ${tool.name}` : `Open ${tool.name}`}
                      >
                        {(tool as any).nativeApp ? <Play className="w-3.5 h-3.5 fill-current" /> : <ExternalLink className="w-3.5 h-3.5" />}
                        <span>{(tool as any).nativeApp ? 'Launch App' : 'Open in Studio'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Self-Hosted Tools Section ── */}
        <div>
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider mb-4">
            Self-Hosted Local Services
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {tools.map((tool) => {
              const Icon = tool.icon;
              return (
                <div
                  key={tool.id}
                  className="group flex flex-col justify-between rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-sm hover:shadow-xl hover:border-studio-emerald dark:hover:border-studio-emerald transition-all"
                >
                  <div>
                    <div className="flex items-start justify-between mb-4">
                      <div
                        className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-md"
                        style={{ backgroundColor: `${tool.color}15`, color: tool.color }}
                      >
                        <Icon className="w-6 h-6" />
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-studio-dark text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-studio-borderDark">
                          {tool.badge}
                        </span>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-studio-emerald/10 text-studio-emerald border border-studio-emerald/25">
                            {tool.kind === 'native' ? 'Local App' : 'Web App'}
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/25">
                            Install
                          </span>
                        </div>
                      </div>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-studio-emerald transition-colors">
                      {tool.name}
                    </h3>
                    <p className="text-xs font-medium text-slate-400 dark:text-slate-500 mb-2">{tool.category}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{tool.description}</p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100 dark:border-studio-borderDark/60 flex items-center justify-between">
                    <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 truncate max-w-[140px]">
                      {tool.url || 'GitHub Releases'}
                    </span>

                    <div className="flex items-center gap-2">
                      {tool.hasBuiltin && (
                        <button
                          onClick={onOpenDictation}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                          title="Open Built-in Dictation"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span>Built-in</span>
                        </button>
                      )}
                      {tool.hostedUrl && !tool.hasBuiltin && (
                        <button
                          onClick={() => onOpenApp(`${tool.id}-hosted`, tool.hostedUrl!, `${tool.name} (Cloud)`)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-studio-slateDark hover:bg-slate-200 dark:hover:bg-studio-borderDark text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                          title={`Open official hosted version (${tool.hostedUrl})`}
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-studio-emerald" />
                          <span>{tool.hostedLabel || 'Cloud'}</span>
                        </button>
                      )}
                      {(() => {
                        const probed = probeIds.includes(tool.id);
                        const active = localToolStatus[tool.id];
                        const label = probed ? (active ? 'Open App' : 'Setup / Docs') : 'Launch';
                        const targetUrl = probed && !active ? ((tool as any).docsUrl || tool.hostedUrl || tool.url) : tool.url;
                        return (
                          <button
                            onClick={() => onOpenApp(tool.id, targetUrl, tool.name)}
                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer ${probed && !active ? 'bg-amber-500 hover:bg-amber-600 text-white' : 'bg-studio-emerald hover:bg-studio-emeraldHover text-white'}`}
                            title={label}
                          >
                            {probed && !active ? <ExternalLink className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                            <span>{label}</span>
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-8">
            <StudioVaultHub
              showFavorites={false}
              showPrompts={false}
              onLaunchTool={(tool: StudioTool) => {
                onOpenApp(tool.id, tool.urlOrCommand, tool.name);
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
