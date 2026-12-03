import React, { useEffect, useState } from "react";

export type StudioTool = {
  id: string;
  name: string;
  category: "Creative & Flyers" | "Voice & Generative AI" | "Local AI & Notes" | "Video & Ops";
  runtime: "Local App" | "Web App" | "Built-in";
  description: string;
  target: string;
  urlOrCommand: string;
  healthPort?: number;
};

export type PromptItem = {
  id: string;
  title: string;
  tag: "Faith Avenue" | "PlusLab" | "AKB Studio" | "Media / AI";
  body: string;
};

export type FavoriteAccount = {
  id: string;
  label: string;
  platform: string;
  starred?: boolean;
  launchUrl?: string;
};

export const VAULT_TOOLS: StudioTool[] = [
  {
    id: "canvix",
    name: "Canvix",
    category: "Creative & Flyers",
    runtime: "Web App",
    description: "Self-hosted Canva alternative with 366 templates & local export",
    target: "Faith Avenue & PlusLab Flyers",
    urlOrCommand: "http://127.0.0.1:3010",
    healthPort: 3010,
  },
  {
    id: "doory",
    name: "Doory",
    category: "Creative & Flyers",
    runtime: "Web App",
    description: "Posters, slides & animated MP4/GIF social exports with zero paywalls",
    target: "AKB Studio OS & Promo Reels",
    urlOrCommand: "http://127.0.0.1:3020",
    healthPort: 3020,
  },
  {
    id: "comfyui",
    name: "ComfyUI",
    category: "Voice & Generative AI",
    runtime: "Local App",
    description: "Node-based GPU workflow engine for local AI images & video",
    target: "Photo & Media Studio",
    urlOrCommand: "http://127.0.0.1:8188",
    healthPort: 8188,
  },
  {
    id: "voxcpm",
    name: "VoxCPM",
    category: "Voice & Generative AI",
    runtime: "Local App",
    description: "Zero-shot local AI voice cloning & text-to-speech web UI",
    target: "Voiceovers & Audio Prompts",
    urlOrCommand: "http://127.0.0.1:7860",
    healthPort: 7860,
  },
  {
    id: "meetily",
    name: "Meetily",
    category: "Local AI & Notes",
    runtime: "Local App",
    description: "Privacy-first local meeting recorder, transcriber & summarizer",
    target: "Briefings & Clinical/Team Notes",
    urlOrCommand: "akb://launch/meetily",
  },
  {
    id: "opencut",
    name: "OpenCut",
    category: "Video & Ops",
    runtime: "Web App",
    description: "Multi-track browser timeline video editor",
    target: "Media Studio & Social Clips",
    urlOrCommand: "http://127.0.0.1:3030",
    healthPort: 3030,
  },
  {
    id: "friction",
    name: "Friction",
    category: "Video & Ops",
    runtime: "Local App",
    description: "Vector & raster motion graphics editor for promos & UI motion",
    target: "ArtCraft & Motion Studio",
    urlOrCommand: "akb://launch/friction",
  },
  {
    id: "screenshot-studio",
    name: "Screenshot Studio",
    category: "Creative & Flyers",
    runtime: "Web App",
    description: "Framed device mockups, 3D effects & video export with no signup",
    target: "AKB Studio OS & App Releases",
    urlOrCommand: "https://screenshotstudio.app",
  },
  {
    id: "invoice-builder",
    name: "Invoice Builder",
    category: "Video & Ops",
    runtime: "Local App",
    description: "Offline invoicing & quoting with local DB, PDF & XLSX export",
    target: "Studio Invoices & Billing",
    urlOrCommand: "akb://launch/invoice-builder",
  },
  {
    id: "syncthing",
    name: "Syncthing",
    category: "Video & Ops",
    runtime: "Local App",
    description: "Continuous peer-to-peer file synchronization across studio devices",
    target: "Studio Sync & Backups",
    urlOrCommand: "http://127.0.0.1:8384",
    healthPort: 8384,
  },
  {
    id: "sill",
    name: "Sill",
    category: "Local AI & Notes",
    runtime: "Local App",
    description: "Local-first link aggregator & social feed reader for research",
    target: "Research & Social Curation",
    urlOrCommand: "akb://launch/sill",
  },
  {
    id: "hatchzip",
    name: "HatchZip",
    category: "Video & Ops",
    runtime: "Local App",
    description: "Fast local archive manager for ZIP, TAR & compressed bundles",
    target: "Asset Packaging & Delivery",
    urlOrCommand: "akb://launch/hatchzip",
  },
];

export const INITIAL_PROMPTS: PromptItem[] = [
  {
    id: "p-1",
    title: "PlusLab Diagnostic Promo Flyer",
    tag: "PlusLab",
    body: "Design a clean, trustworthy diagnostic lab promotional flyer for PlusLab & Diagnostics in Tema/Ashaiman highlighting fast lab results, ultrasound/imaging, and patient care, using emerald, crisp white, and gold accents.",
  },
  {
    id: "p-2",
    title: "Faith Avenue Maternity & Outreach Reel",
    tag: "Faith Avenue",
    body: "Write a warm, reassuring 25-second short-form video script and caption for Faith Avenue Hospital focusing on maternal care, antenatal checkups, and community health outreach.",
  },
  {
    id: "p-3",
    title: "AKB Studio OS Feature Showcase",
    tag: "AKB Studio",
    body: "Create a concise product spotlight copy for AKB Studio OS 2.0 highlighting multi-account workspace speed, local AI tools, and creative production without monthly subscription lock-in.",
  },
];

interface StudioVaultHubProps {
  favorites?: FavoriteAccount[];
  onLaunchTool?: (tool: StudioTool) => void;
  onOpenAccount?: (account: FavoriteAccount) => void;
  showFavorites?: boolean;
  showPrompts?: boolean;
  showTools?: boolean;
}

export const StudioVaultHub: React.FC<StudioVaultHubProps> = ({
  favorites = [
    { id: "wa-glow", label: "Glow number", platform: "WhatsApp", starred: true },
    { id: "wa-0257", label: "0257040067", platform: "WhatsApp", starred: true },
  ],
  onLaunchTool,
  onOpenAccount,
  showFavorites = true,
  showPrompts = true,
  showTools = true,
}) => {
  const [onlinePorts, setOnlinePorts] = useState<Record<number, boolean>>({});
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [prompts, setPrompts] = useState<PromptItem[]>(() => {
    try {
      const saved = localStorage.getItem("akb_studio_prompt_vault_v1");
      return saved ? JSON.parse(saved) : INITIAL_PROMPTS;
    } catch {
      return INITIAL_PROMPTS;
    }
  });
  const [promptFilter, setPromptFilter] = useState<string>("All");
  const [showAddPrompt, setShowAddPrompt] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newTag, setNewTag] = useState<PromptItem["tag"]>("Faith Avenue");
  const [newBody, setNewBody] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("akb_studio_prompt_vault_v1", JSON.stringify(prompts));
    } catch {
      // Ignore storage quota errors in restricted contexts
    }
  }, [prompts]);

  // Lightweight localhost port health check (no-cors fetch timeout)
  useEffect(() => {
    if (!showTools) return;
    let cancelled = false;
    const ports = VAULT_TOOLS.map((t) => t.healthPort).filter(
      (p): p is number => typeof p === "number"
    );

    const checkPorts = async () => {
      const results: Record<number, boolean> = {};
      await Promise.all(
        ports.map(async (port) => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 900);
          try {
            await fetch(`http://127.0.0.1:${port}`, {
              mode: "no-cors",
              signal: controller.signal,
            });
            results[port] = true;
          } catch {
            results[port] = false;
          } finally {
            clearTimeout(timer);
          }
        })
      );
      if (!cancelled) setOnlinePorts(results);
    };

    checkPorts();
    const interval = setInterval(checkPorts, 15000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [showTools]);

  const handleLaunch = (tool: StudioTool) => {
    if (onLaunchTool) {
      onLaunchTool(tool);
      return;
    }
    const electronApi = (window as unknown as {
      akbStudio?: { openExternal?: (url: string) => void };
    }).akbStudio;
    if (electronApi?.openExternal) {
      electronApi.openExternal(tool.urlOrCommand);
    } else if (tool.urlOrCommand.startsWith("http")) {
      window.open(tool.urlOrCommand, "_blank", "noopener,noreferrer");
    }
  };

  const handleCopyPrompt = async (item: PromptItem) => {
    try {
      await navigator.clipboard.writeText(item.body);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1500);
    } catch {
      // Fallback ignored if clipboard permission denied
    }
  };

  const handleCreatePrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newBody.trim()) return;
    const created: PromptItem = {
      id: `p-${Date.now()}`,
      title: newTitle.trim(),
      tag: newTag,
      body: newBody.trim(),
    };
    setPrompts((prev) => [created, ...prev]);
    setNewTitle("");
    setNewBody("");
    setShowAddPrompt(false);
  };

  const categories = [
    "All",
    "Creative & Flyers",
    "Voice & Generative AI",
    "Local AI & Notes",
    "Video & Ops",
  ];

  const visibleTools =
    categoryFilter === "All"
      ? VAULT_TOOLS
      : VAULT_TOOLS.filter((t) => t.category === categoryFilter);

  const visiblePrompts =
    promptFilter === "All"
      ? prompts
      : prompts.filter((p) => p.tag === promptFilter);

  return (
    <section className="space-y-6 bg-[#0f172a] p-5 text-slate-100 rounded-xl border border-slate-800">
      {/* 1. Dark-Mode Favorites Bar */}
      {showFavorites && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-amber-400 text-sm">★</span>
              <h3 className="text-sm font-semibold tracking-wide text-slate-100">Favorites</h3>
            </div>
            <span className="rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-300">
              1-Click Launch
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {favorites.map((fav) => (
              <div
                key={fav.id}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 transition hover:border-rose-500/40"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <p className="truncate text-sm font-semibold text-slate-100">{fav.label}</p>
                  </div>
                  <p className="text-xs text-slate-400">{fav.platform}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAccount?.(fav)}
                  className="ml-3 shrink-0 rounded-md border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25"
                >
                  Launch →
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Vault Creative, Local AI & Studio Tools Grid */}
      {showTools && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold tracking-wide text-slate-100">
                Vault Creative & Local AI Hub
              </h3>
              <p className="text-xs text-slate-400">
                Self-hosted flyers, local voice/media generators, offline AI & ops utilities
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? "bg-rose-500 text-white"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleTools.map((tool) => {
              const isLive = tool.healthPort ? Boolean(onlinePorts[tool.healthPort]) : false;
              return (
                <div
                  key={tool.id}
                  className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#0b1220] p-3.5 transition hover:border-slate-700"
                >
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-100">{tool.name}</span>
                      {tool.healthPort ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            isLive
                              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                              : "bg-slate-800 text-slate-400 border border-slate-700"
                          }`}
                        >
                          {isLive ? "Online" : "Offline"}
                        </span>
                      ) : (
                        <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                          {tool.runtime}
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-400">{tool.description}</p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5">
                    <span className="truncate text-[11px] text-slate-400">{tool.target}</span>
                    <button
                      type="button"
                      onClick={() => handleLaunch(tool)}
                      className="ml-2 shrink-0 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-rose-500/50 hover:text-white"
                    >
                      {isLive ? "Open" : "Launch"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Upgraded Studio Prompt Vault (Filters + Add Prompt + 1-Click Copy) */}
      {showPrompts && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="mr-2 text-sm font-semibold tracking-wide text-slate-100">
                Studio Prompt Vault
              </h3>
              {["All", "Faith Avenue", "PlusLab", "AKB Studio", "Media / AI"].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setPromptFilter(tag)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                    promptFilter === tag
                      ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                      : "bg-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowAddPrompt((prev) => !prev)}
              className="rounded-md bg-rose-500 px-3 py-1 text-xs font-semibold text-white transition hover:bg-rose-600"
            >
              {showAddPrompt ? "Cancel" : "+ Add Prompt"}
            </button>
          </div>

          {showAddPrompt && (
            <form
              onSubmit={handleCreatePrompt}
              className="mb-3 space-y-2.5 rounded-lg border border-slate-700 bg-[#0b1220] p-3"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Prompt title (e.g., Ultrasound Promo Flyer)"
                  className="sm:col-span-2 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  required
                />
                <select
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value as PromptItem["tag"])}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                >
                  <option value="Faith Avenue">Faith Avenue</option>
                  <option value="PlusLab">PlusLab</option>
                  <option value="AKB Studio">AKB Studio</option>
                  <option value="Media / AI">Media / AI</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder="Write your reusable prompt..."
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                required
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  Save Prompt
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {visiblePrompts.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-slate-800 bg-[#0b1220] p-3"
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-100">{item.title}</span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                      {item.tag}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyPrompt(item)}
                    className="rounded bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-300 transition hover:bg-slate-700 hover:text-white"
                  >
                    {copiedId === item.id ? "Copied ✓" : "Copy"}
                  </button>
                </div>
                <p className="text-xs leading-relaxed text-slate-400">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
