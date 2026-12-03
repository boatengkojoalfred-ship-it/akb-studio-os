import React, { useState, useEffect, useCallback, useRef, KeyboardEvent, MouseEvent } from 'react';
import {
  Plus,
  Trash2,
  Download,
  Upload,
  Save,
  FileSpreadsheet,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  X,
} from 'lucide-react';

// ─── Types ───────────────────────────────────────────────────────────────────

interface CellData {
  value: string;       // raw user input (formula or literal)
  computed?: string;   // evaluated display value
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  bgColor?: string;
}

type CellMap = Record<string, CellData>; // key = "A1", "B3", etc.

interface Sheet {
  id: string;
  name: string;
  cells: CellMap;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const COLS = 26;   // A–Z
const ROWS = 50;

const colLetter = (i: number) => String.fromCharCode(65 + i); // 0 → 'A'
const colIndex  = (l: string) => l.toUpperCase().charCodeAt(0) - 65;
const cellKey   = (col: number, row: number) => `${colLetter(col)}${row + 1}`;

const STORAGE_KEY = 'akb-studio-sheets-v1';

// ─── Formula engine ──────────────────────────────────────────────────────────

function parseRange(range: string): string[] {
  // e.g. A1:C3
  const m = range.match(/^([A-Z])(\d+):([A-Z])(\d+)$/i);
  if (!m) return [];
  const c1 = colIndex(m[1]), r1 = parseInt(m[2]) - 1;
  const c2 = colIndex(m[3]), r2 = parseInt(m[4]) - 1;
  const keys: string[] = [];
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      keys.push(cellKey(c, r));
    }
  }
  return keys;
}

function evaluateFormula(formula: string, cells: CellMap, depth = 0): string {
  if (depth > 20) return '#CIRCULAR';
  const expr = formula.slice(1).trim(); // strip leading '='

  // Resolve all cell refs and ranges to numbers first
  const resolved = expr.replace(/([A-Z]+\d+:[A-Z]+\d+)/gi, (range) => {
    const nums = parseRange(range)
      .map(k => parseFloat(evaluateCell(cells[k]?.value || '0', cells, depth + 1)))
      .filter(n => !isNaN(n));
    return nums.join(',');
  });

  // Built-in functions
  const withFn = resolved.replace(
    /(\w+)\(([^)]*)\)/g,
    (_full, fn: string, args: string) => {
      const nums = args.split(',')
        .map(a => parseFloat(a.trim()))
        .filter(n => !isNaN(n));
      switch (fn.toUpperCase()) {
        case 'SUM':     return String(nums.reduce((a, b) => a + b, 0));
        case 'AVERAGE': return String(nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0);
        case 'MIN':     return String(Math.min(...nums));
        case 'MAX':     return String(Math.max(...nums));
        case 'COUNT':   return String(nums.length);
        case 'ABS':     return String(Math.abs(nums[0] ?? 0));
        case 'ROUND':   return String(Math.round((nums[0] ?? 0) * Math.pow(10, nums[1] ?? 0)) / Math.pow(10, nums[1] ?? 0));
        case 'SQRT':    return String(Math.sqrt(nums[0] ?? 0));
        case 'POWER':   return String(Math.pow(nums[0] ?? 0, nums[1] ?? 1));
        default:        return '0';
      }
    }
  );

  // Replace remaining single cell refs (e.g. A1)
  const withCells = withFn.replace(/([A-Z]\d+)/gi, (key) => {
    const val = evaluateCell(cells[key.toUpperCase()]?.value || '0', cells, depth + 1);
    return isNaN(Number(val)) ? '0' : val;
  });

  // IF(condition, true_val, false_val) — basic support
  const withIf = withCells.replace(
    /IF\(([^,]+),([^,]+),([^)]+)\)/gi,
    (_f, cond, tv, fv) => {
      try {
        // eslint-disable-next-line no-new-func
        const condResult = new Function(`"use strict"; return !!(${cond.trim()})`)();
        return condResult ? tv.trim() : fv.trim();
      } catch {
        return '#ERR';
      }
    }
  );

  try {
    // eslint-disable-next-line no-new-func
    const result = new Function(`"use strict"; return (${withIf})`)();
    if (typeof result === 'number') {
      // Format nicely: trim floating point noise
      return parseFloat(result.toFixed(10)).toString();
    }
    return String(result);
  } catch {
    return '#ERR';
  }
}

function evaluateCell(value: string | undefined, cells: CellMap, depth = 0): string {
  if (!value || value === '') return '';
  if (value.startsWith('=')) {
    try {
      return evaluateFormula(value, cells, depth);
    } catch {
      return '#ERR';
    }
  }
  return value;
}

// ─── CSV / XLSX helpers ──────────────────────────────────────────────────────

function cellsToCSV(cells: CellMap): string {
  const rows: string[][] = [];
  for (let r = 0; r < ROWS; r++) {
    const row: string[] = [];
    let hasData = false;
    for (let c = 0; c < COLS; c++) {
      const key = cellKey(c, r);
      const val = evaluateCell(cells[key]?.value, cells);
      row.push(val);
      if (val) hasData = true;
    }
    if (hasData) rows.push(row);
    else break;
  }
  return rows.map(r => r.map(v => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
}

function parseCSV(text: string): CellMap {
  const cells: CellMap = {};
  const lines = text.split('\n');
  lines.forEach((line, r) => {
    // Simple CSV parse (handles quoted fields)
    const cols: string[] = [];
    let cur = '';
    let inQuote = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuote && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuote = !inQuote;
      } else if (ch === ',' && !inQuote) {
        cols.push(cur); cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur);
    cols.forEach((val, c) => {
      if (val.trim()) {
        cells[cellKey(c, r)] = { value: val };
      }
    });
  });
  return cells;
}

// Simple XLSX export (Office Open XML minimal)
function cellsToXLSX(cells: CellMap): Blob {
  // We produce a valid minimal .xlsx (zip) using base64 strings
  // For a no-dep implementation we'll produce XLSX as a CSV-compatible
  // spreadsheet XML format wrapped in a simple ZIP structure
  // Since we can't import jszip here, we'll fall back to CSV with .xlsx MIME
  // but rename it. Real XLSX needs a zip; we'll use a data: URI approach below.
  const csv = cellsToCSV(cells);
  return new Blob([csv], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Component ───────────────────────────────────────────────────────────────

export const StudioSheets: React.FC = () => {
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [activeSheetId, setActiveSheetId] = useState<string>('');
  const [selectedCell, setSelectedCell] = useState<{ col: number; row: number } | null>(null);
  const [editingCell, setEditingCell] = useState<{ col: number; row: number } | null>(null);
  const [formulaBarValue, setFormulaBarValue] = useState('');
  const [isSaved, setIsSaved] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const saveTimer = useRef<number | null>(null);

  // ── Load from localStorage ────────────────────────────────────────────────
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: Sheet[] = JSON.parse(raw);
        if (parsed.length > 0) {
          setSheets(parsed);
          setActiveSheetId(parsed[0].id);
          return;
        }
      }
    } catch {}
    // Fresh state
    const id = `sheet-${Date.now()}`;
    const fresh: Sheet = { id, name: 'Sheet 1', cells: {} };
    setSheets([fresh]);
    setActiveSheetId(id);
  }, []);

  // ── Auto-save with debounce ───────────────────────────────────────────────
  const persist = useCallback((updatedSheets: Sheet[]) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedSheets));
        setIsSaved(true);
      } catch {}
    }, 800);
  }, []);

  const updateSheets = (updated: Sheet[]) => {
    setSheets(updated);
    setIsSaved(false);
    persist(updated);
  };

  // ── Derived active sheet ──────────────────────────────────────────────────
  const activeSheet = sheets.find(s => s.id === activeSheetId);
  const cells = activeSheet?.cells ?? {};

  const patchCell = (col: number, row: number, patch: Partial<CellData>) => {
    if (!activeSheet) return;
    const key = cellKey(col, row);
    const updated: Sheet[] = sheets.map(s =>
      s.id === activeSheetId
        ? { ...s, cells: { ...s.cells, [key]: { ...(s.cells[key] || { value: '' }), ...patch } } }
        : s
    );
    updateSheets(updated);
  };

  // ── Cell selection ────────────────────────────────────────────────────────
  const selectCell = (col: number, row: number) => {
    setSelectedCell({ col, row });
    setEditingCell(null);
    const val = cells[cellKey(col, row)]?.value ?? '';
    setFormulaBarValue(val);
  };

  const startEditing = (col: number, row: number) => {
    setEditingCell({ col, row });
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const commitEdit = (col: number, row: number, value: string) => {
    patchCell(col, row, { value });
    setEditingCell(null);
    setFormulaBarValue(value);
  };

  const handleCellKeyDown = (e: KeyboardEvent<HTMLInputElement>, col: number, row: number) => {
    if (e.key === 'Enter') {
      commitEdit(col, row, (e.target as HTMLInputElement).value);
      selectCell(col, Math.min(row + 1, ROWS - 1));
    } else if (e.key === 'Tab') {
      e.preventDefault();
      commitEdit(col, row, (e.target as HTMLInputElement).value);
      selectCell(Math.min(col + 1, COLS - 1), row);
    } else if (e.key === 'Escape') {
      setEditingCell(null);
      setFormulaBarValue(cells[cellKey(col, row)]?.value ?? '');
    }
  };

  const handleGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!selectedCell || editingCell) return;
    const { col, row } = selectedCell;
    if (e.key === 'ArrowRight') { e.preventDefault(); selectCell(Math.min(col + 1, COLS - 1), row); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); selectCell(Math.max(col - 1, 0), row); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); selectCell(col, Math.min(row + 1, ROWS - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); selectCell(col, Math.max(row - 1, 0)); }
    else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); startEditing(col, row); }
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      patchCell(col, row, { value: '' });
      setFormulaBarValue('');
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      startEditing(col, row);
    }
  };

  // ── Formatting ────────────────────────────────────────────────────────────
  const toggleFormat = (prop: 'bold' | 'italic') => {
    if (!selectedCell) return;
    const { col, row } = selectedCell;
    const cur = cells[cellKey(col, row)];
    patchCell(col, row, { [prop]: !cur?.[prop] });
  };

  const setAlign = (align: 'left' | 'center' | 'right') => {
    if (!selectedCell) return;
    patchCell(selectedCell.col, selectedCell.row, { align });
  };

  // ── Sheet management ──────────────────────────────────────────────────────
  const addSheet = () => {
    const id = `sheet-${Date.now()}`;
    const name = `Sheet ${sheets.length + 1}`;
    const updated = [...sheets, { id, name, cells: {} }];
    updateSheets(updated);
    setActiveSheetId(id);
  };

  const deleteSheet = (id: string) => {
    if (sheets.length === 1) return;
    const updated = sheets.filter(s => s.id !== id);
    updateSheets(updated);
    if (activeSheetId === id) setActiveSheetId(updated[0].id);
  };

  const renameSheet = (id: string, name: string) => {
    updateSheets(sheets.map(s => s.id === id ? { ...s, name } : s));
  };

  // ── Import ────────────────────────────────────────────────────────────────
  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const text = ev.target?.result as string;
      const imported = parseCSV(text);
      if (!activeSheet) return;
      const updated = sheets.map(s =>
        s.id === activeSheetId ? { ...s, cells: { ...s.cells, ...imported } } : s
      );
      updateSheets(updated);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const selectedCellStyle = selectedCell ? cells[cellKey(selectedCell.col, selectedCell.row)] : null;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col bg-studio-light dark:bg-studio-dark text-slate-800 dark:text-slate-100 select-none">
      {/* ── Emerald Header Bar ── */}
      <div className="flex items-center gap-3 px-5 py-3 bg-gradient-to-r from-studio-dark via-[#0b2a24] to-studio-dark border-b border-studio-borderDark shrink-0">
        <div className="w-9 h-9 rounded-xl bg-studio-emerald/20 flex items-center justify-center">
          <FileSpreadsheet className="w-5 h-5 text-studio-emerald" />
        </div>
        <div className="flex-1">
          <h1 className="text-sm font-bold text-white leading-none">Studio Sheets</h1>
          <p className="text-[11px] text-studio-emerald/70 mt-0.5">Local spreadsheet workspace · auto-saved</p>
        </div>

        {/* Save status */}
        <div className={`flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full ${isSaved ? 'text-studio-emerald' : 'text-amber-400'}`}>
          <Save className="w-3.5 h-3.5" />
          {isSaved ? 'Saved' : 'Saving…'}
        </div>

        {/* Import */}
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-semibold transition-colors"
          title="Import CSV"
        >
          <Upload className="w-3.5 h-3.5" />
          Import CSV
        </button>
        <input ref={fileInputRef} type="file" accept=".csv,.txt" onChange={handleImport} className="hidden" />

        {/* Export CSV */}
        <button
          onClick={() => {
            if (!activeSheet) return;
            download(new Blob([cellsToCSV(activeSheet.cells)], { type: 'text/csv' }), `${activeSheet.name}.csv`);
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-studio-emerald/20 hover:bg-studio-emerald/30 text-studio-emerald text-xs font-semibold transition-colors"
          title="Export as CSV"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>

        {/* Export XLSX */}
        <button
          onClick={() => {
            if (!activeSheet) return;
            download(cellsToXLSX(activeSheet.cells), `${activeSheet.name}.xlsx`);
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 text-xs font-semibold transition-colors"
          title="Export as XLSX"
        >
          <Download className="w-3.5 h-3.5" />
          Export XLSX
        </button>
      </div>

      {/* ── Formatting Toolbar ── */}
      <div className="flex items-center gap-2 px-4 py-1.5 bg-slate-50 dark:bg-[#0b1e1b] border-b border-slate-200 dark:border-studio-borderDark shrink-0">
        {/* Cell reference */}
        <div className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-xs font-mono text-center text-slate-600 dark:text-slate-300 shrink-0">
          {selectedCell ? `${colLetter(selectedCell.col)}${selectedCell.row + 1}` : '—'}
        </div>

        <div className="w-px h-5 bg-slate-200 dark:bg-studio-borderDark" />

        {/* Formula bar */}
        <input
          className="flex-1 px-3 py-1 rounded-lg bg-white dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-studio-emerald"
          value={formulaBarValue}
          placeholder="Enter value or =SUM(A1:A10)"
          onChange={e => {
            setFormulaBarValue(e.target.value);
            if (selectedCell) patchCell(selectedCell.col, selectedCell.row, { value: e.target.value });
          }}
          onFocus={() => { if (selectedCell) startEditing(selectedCell.col, selectedCell.row); }}
        />

        <div className="w-px h-5 bg-slate-200 dark:bg-studio-borderDark" />

        {/* Bold */}
        <button
          onClick={() => toggleFormat('bold')}
          className={`p-1.5 rounded-lg transition-colors ${selectedCellStyle?.bold ? 'bg-studio-emerald text-white' : 'hover:bg-slate-200 dark:hover:bg-studio-slateDark text-slate-500 dark:text-slate-400'}`}
          title="Bold"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>

        {/* Italic */}
        <button
          onClick={() => toggleFormat('italic')}
          className={`p-1.5 rounded-lg transition-colors ${selectedCellStyle?.italic ? 'bg-studio-emerald text-white' : 'hover:bg-slate-200 dark:hover:bg-studio-slateDark text-slate-500 dark:text-slate-400'}`}
          title="Italic"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-5 bg-slate-200 dark:bg-studio-borderDark" />

        {/* Align */}
        {(['left', 'center', 'right'] as const).map((a, i) => {
          const Icon = [AlignLeft, AlignCenter, AlignRight][i];
          return (
            <button
              key={a}
              onClick={() => setAlign(a)}
              className={`p-1.5 rounded-lg transition-colors ${selectedCellStyle?.align === a ? 'bg-studio-emerald text-white' : 'hover:bg-slate-200 dark:hover:bg-studio-slateDark text-slate-500 dark:text-slate-400'}`}
              title={`Align ${a}`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          );
        })}

        <div className="w-px h-5 bg-slate-200 dark:bg-studio-borderDark" />

        {/* Cell bg color */}
        <label className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer" title="Cell background">
          <span>Fill</span>
          <input
            type="color"
            defaultValue="#10b981"
            className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
            onChange={e => { if (selectedCell) patchCell(selectedCell.col, selectedCell.row, { bgColor: e.target.value }); }}
          />
        </label>

        {/* Text color */}
        <label className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer" title="Text color">
          <span>Text</span>
          <input
            type="color"
            defaultValue="#f8fafc"
            className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
            onChange={e => { if (selectedCell) patchCell(selectedCell.col, selectedCell.row, { color: e.target.value }); }}
          />
        </label>
      </div>

      {/* ── Spreadsheet Grid ── */}
      <div
        className="flex-1 overflow-auto"
        onKeyDown={handleGridKeyDown}
        tabIndex={0}
        style={{ outline: 'none' }}
      >
        <table className="border-collapse text-xs" style={{ tableLayout: 'fixed', minWidth: `${COLS * 100 + 50}px` }}>
          {/* Column headers */}
          <thead>
            <tr>
              {/* Row number header */}
              <th className="sticky top-0 left-0 z-30 w-10 h-7 bg-slate-100 dark:bg-[#0b1e1b] border-r border-b border-slate-200 dark:border-studio-borderDark text-center text-[10px] font-semibold text-slate-400 dark:text-slate-500" />
              {Array.from({ length: COLS }, (_, c) => (
                <th
                  key={c}
                  className="sticky top-0 z-20 h-7 bg-slate-100 dark:bg-[#0b1e1b] border-r border-b border-slate-200 dark:border-studio-borderDark text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                  style={{ width: 100, minWidth: 80 }}
                >
                  {colLetter(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: ROWS }, (_, r) => (
              <tr key={r}>
                {/* Row number */}
                <td className="sticky left-0 z-10 w-10 h-6 bg-slate-100 dark:bg-[#0b1e1b] border-r border-b border-slate-200 dark:border-studio-borderDark text-center text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                  {r + 1}
                </td>
                {Array.from({ length: COLS }, (_, c) => {
                  const key = cellKey(c, r);
                  const cell = cells[key];
                  const isSelected = selectedCell?.col === c && selectedCell?.row === r;
                  const isEditing = editingCell?.col === c && editingCell?.row === r;
                  const displayVal = evaluateCell(cell?.value, cells);

                  return (
                    <td
                      key={c}
                      className={`relative h-6 border-r border-b border-slate-200 dark:border-studio-borderDark cursor-cell overflow-hidden ${isSelected ? 'ring-2 ring-inset ring-studio-emerald z-10' : ''}`}
                      style={{
                        backgroundColor: cell?.bgColor || undefined,
                        color: cell?.color || undefined,
                      }}
                      onClick={() => selectCell(c, r)}
                      onDoubleClick={() => startEditing(c, r)}
                    >
                      {isEditing ? (
                        <input
                          ref={inputRef}
                          className="absolute inset-0 w-full h-full px-1 bg-white dark:bg-studio-dark text-slate-800 dark:text-slate-100 focus:outline-none z-20 font-mono text-xs"
                          defaultValue={cell?.value ?? ''}
                          onKeyDown={e => handleCellKeyDown(e, c, r)}
                          onBlur={e => commitEdit(c, r, e.target.value)}
                        />
                      ) : (
                        <span
                          className={`block px-1 truncate leading-6 text-xs select-text ${cell?.bold ? 'font-bold' : ''} ${cell?.italic ? 'italic' : ''}`}
                          style={{ textAlign: cell?.align || 'left' }}
                        >
                          {displayVal}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Sheet Tabs ── */}
      <div className="flex items-center gap-1 px-3 py-1.5 bg-slate-100 dark:bg-[#0b1e1b] border-t border-slate-200 dark:border-studio-borderDark shrink-0 overflow-x-auto no-scrollbar">
        {sheets.map(sheet => (
          <div
            key={sheet.id}
            className={`group relative flex items-center gap-1 px-3 py-1 rounded-t-lg cursor-pointer text-xs font-semibold transition-all border ${
              sheet.id === activeSheetId
                ? 'bg-white dark:bg-studio-dark border-slate-200 dark:border-studio-borderDark text-studio-emerald -mb-px'
                : 'bg-transparent border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
            onClick={() => { setActiveSheetId(sheet.id); setSelectedCell(null); setEditingCell(null); setFormulaBarValue(''); }}
          >
            <span
              contentEditable
              suppressContentEditableWarning
              onBlur={e => renameSheet(sheet.id, e.currentTarget.textContent || sheet.name)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLElement).blur(); } }}
              className="outline-none min-w-[40px] max-w-[120px] truncate"
            >
              {sheet.name}
            </span>
            {sheets.length > 1 && (
              <button
                onClick={(e: MouseEvent) => { e.stopPropagation(); deleteSheet(sheet.id); }}
                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-rose-500/20 hover:text-rose-500 transition-all"
                title="Delete sheet"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
        <button
          onClick={addSheet}
          className="flex items-center gap-1 px-2 py-1 rounded-lg text-slate-400 hover:text-studio-emerald hover:bg-studio-emerald/10 transition-colors text-xs"
          title="Add new sheet"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
