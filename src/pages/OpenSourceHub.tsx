import React from 'react';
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
} from 'lucide-react';
import { AppSettings } from '../types';

interface OpenSourceHubProps {
  settings: AppSettings;
  onOpenApp: (appId: string, url: string, title: string) => void;
  onOpenSettings: () => void;
  onOpenDictation: () => void;
}

export const OpenSourceHub: React.FC<OpenSourceHubProps> = ({
  settings,
  onOpenApp,
  onOpenSettings,
  onOpenDictation,
}) => {
  const tools = [
    {
      id: 'postiz',
      name: 'Postiz',
      category: 'Social Scheduler',
      description: 'Open-source social media management and autonomous scheduling tool for Instagram, TikTok & YouTube.',
      url: settings.openSourceEndpoints.postiz || 'http://localhost:3000',
      hostedUrl: 'https://platform.postiz.com',
      hostedLabel: 'Hosted Cloud',
      icon: Calendar,
      color: '#f97316',
      badge: 'Social Media',
    },
    {
      id: 'openwhispr',
      name: 'OpenWhispr',
      category: 'Voice Dictation',
      description: 'Local AI speech-to-text dictation model for rapid scriptwriting, shoot notes, and prompt drafting.',
      url: settings.openSourceEndpoints.openwhispr || 'http://localhost:8000',
      hostedUrl: '',
      icon: Mic,
      color: '#10b981',
      badge: 'Voice AI',
      hasBuiltin: true,
    },
    {
      id: 'appflowy',
      name: 'AppFlowy',
      category: 'Docs & Wikis',
      description: 'Privacy-first, open-source Notion alternative for production wikis, shoot briefs, and project timelines.',
      url: settings.openSourceEndpoints.appflowy || 'http://localhost:8080',
      hostedUrl: 'https://appflowy.com',
      hostedLabel: 'Hosted Cloud',
      icon: Layers,
      color: '#3b82f6',
      badge: 'Knowledge Base',
    },
    {
      id: 'nocodb',
      name: 'NocoDB',
      category: 'Client & Shoot Tracker',
      description: 'Airtable alternative turning any database into an interactive smart spreadsheet for creative shoots & invoices.',
      url: settings.openSourceEndpoints.nocodb || 'http://localhost:8082',
      hostedUrl: 'https://app.nocodb.com',
      hostedLabel: 'Hosted Cloud',
      icon: Database,
      color: '#8b5cf6',
      badge: 'Client CRM',
    },
    {
      id: 'voicestudio',
      name: 'VoiceStudio',
      category: 'Audio & Voice Synthesis',
      description: 'Open-source audio and AI voice generator for video voiceovers, character voices, and podcasts.',
      url: settings.openSourceEndpoints.voicestudio || 'http://localhost:7860',
      hostedUrl: 'https://aistudio.google.com',
      hostedLabel: 'Hosted AI',
      icon: Radio,
      color: '#ec4899',
      badge: 'Audio Gen',
    },
    {
      id: 'openGenerativeAi',
      name: 'Open-Generative-AI',
      category: 'Local Generative Studio',
      description: 'Unified gateway for local LLM text generation and visual diffusion models directly on your hardware.',
      url: settings.openSourceEndpoints.openGenerativeAi || 'http://localhost:5000',
      hostedUrl: 'https://aistudio.google.com',
      hostedLabel: 'Hosted AI',
      icon: Sparkles,
      color: '#06b6d4',
      badge: 'Generative AI',
    },
    {
      id: 'seedvr2',
      name: 'SeedVR2',
      category: 'Video & Photo Upscaler',
      description: 'High-resolution AI upscaler and enhancer for 4K video frames, client headshots, and archival assets.',
      url: settings.openSourceEndpoints.seedvr2 || 'http://localhost:7865',
      hostedUrl: 'https://aistudio.google.com',
      hostedLabel: 'Hosted AI',
      icon: Maximize2,
      color: '#eab308',
      badge: 'Visual Upscaling',
    },
  ];

  return (
    <div className="h-full overflow-y-auto p-8 select-text">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-studio-borderDark">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 dark:bg-cyan-500/20 flex items-center justify-center text-cyan-400">
              <Boxes className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Open-Source Studio Hub</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Self-hosted creative powerhouses integrated into AKB Studio OS with customizable local endpoints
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

        {/* Grid of Tools */}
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
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-studio-dark text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-studio-borderDark">
                      {tool.badge}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-studio-emerald transition-colors">
                    {tool.name}
                  </h3>
                  <p className="text-xs font-medium text-slate-400 dark:text-slate-500 mb-2">
                    {tool.category}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {tool.description}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-studio-borderDark/60 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 truncate max-w-[140px]">
                    {tool.url}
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
                    <button
                      onClick={() => onOpenApp(tool.id, tool.url, tool.name)}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                      title="Launch local service"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Launch</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
