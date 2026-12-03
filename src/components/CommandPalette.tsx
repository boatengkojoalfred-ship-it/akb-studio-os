import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, CornerDownLeft, ArrowUp, ArrowDown, X, Globe } from 'lucide-react';

export interface CommandItem {
  id: string;
  label: string;
  subtitle?: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string;
  action: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  items: CommandItem[];
  onOpenUrl?: (url: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose, items, onOpenUrl }) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    const matches = items.filter((item) =>
      `${item.label} ${item.subtitle || ''} ${item.category} ${item.keywords || ''}`
        .toLowerCase()
        .includes(q)
    );
    const raw = query.trim();
    if (/^(https?:\/\/)?[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(raw)) {
      const url = raw.startsWith('http') ? raw : `https://${raw}`;
      matches.push({
        id: 'open-url',
        label: `Open ${raw}`,
        subtitle: url,
        category: 'Web URL',
        icon: Globe,
        keywords: url,
        action: () => {
          if (onOpenUrl) onOpenUrl(url);
          else window.open(url, '_blank', 'noopener,noreferrer');
        },
      });
    }
    return matches;
  }, [items, query, onOpenUrl]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const el = listRef.current?.querySelector(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  const grouped = useMemo(() => {
    const groups: Array<{ category: string; entries: Array<{ item: CommandItem; index: number }> }> = [];
    filtered.forEach((item, index) => {
      let group = groups.find((g) => g.category === item.category);
      if (!group) {
        group = { category: item.category, entries: [] };
        groups.push(group);
      }
      group.entries.push({ item, index });
    });
    return groups;
  }, [filtered]);

  if (!isOpen) return null;

  const runItem = (item: CommandItem) => {
    onClose();
    item.action();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selected = filtered[activeIndex];
      if (selected) runItem(selected);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center bg-black/60 backdrop-blur-sm pt-[10vh] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[76vh] flex flex-col rounded-3xl bg-studio-cardDark/95 border border-studio-borderDark shadow-2xl overflow-hidden text-slate-100"
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b border-studio-borderDark/70">
          <Search className="w-5 h-5 text-studio-emerald shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to an account, profile, tool, page, or URL…"
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-white/10 transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div ref={listRef} className="flex-1 overflow-y-auto py-2 px-2">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No matches for “{query}”</div>
          ) : (
            grouped.map((group) => (
              <div key={group.category} className="mb-2">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  {group.category}
                </div>
                {group.entries.map(({ item, index }) => {
                  const Icon = item.icon;
                  const active = index === activeIndex;
                  return (
                    <button
                      key={item.id}
                      data-index={index}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => runItem(item)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                        active ? 'bg-studio-emerald/20 ring-1 ring-studio-emerald/50' : 'hover:bg-white/5'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-studio-emerald' : 'text-slate-400'}`} />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-200 truncate">{item.label}</div>
                        {item.subtitle && (
                          <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>
                        )}
                      </div>
                      {active && <CornerDownLeft className="w-3.5 h-3.5 text-studio-emerald shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center gap-4 px-5 py-2.5 border-t border-studio-borderDark/70 text-[10px] text-slate-500">
          <span className="flex items-center gap-1"><ArrowUp className="w-3 h-3" /><ArrowDown className="w-3 h-3" /> navigate</span>
          <span className="flex items-center gap-1"><CornerDownLeft className="w-3 h-3" /> open</span>
          <span>esc to close</span>
          <span className="ml-auto">{filtered.length} result{filtered.length === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
  );
};
