import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Users,
  Plus,
  Trash2,
  Download,
  Upload,
  Save,
  CheckCircle2,
  Receipt,
  Coins,
  X,
} from 'lucide-react';
import { PDFDocument, PDFFont, StandardFonts, rgb } from 'pdf-lib';
import { downloadBlob } from '../utils/pdf';

type Currency = 'GHC' | 'USD';
type DocType = 'quote' | 'invoice';

interface Client {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
}

interface ServiceItem {
  id: string;
  name: string;
  description: string;
  price: number;
}

interface LineItem {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
}

interface InvoiceDoc {
  id: string;
  number: string;
  type: DocType;
  clientId: string;
  currency: Currency;
  date: string;
  dueDate: string;
  title: string;
  notes: string;
  items: LineItem[];
  taxPercent: number;
  discount: number;
  amountPaid: number;
  createdAt: number;
}

const STORAGE_KEY = 'akb-studio-invoices-v1';
const today = () => new Date().toISOString().slice(0, 10);

const emptyDoc = (): InvoiceDoc => ({
  id: '',
  number: `INV-${Date.now().toString().slice(-6)}`,
  type: 'invoice',
  clientId: '',
  currency: 'GHC',
  date: today(),
  dueDate: today(),
  title: 'Creative Services',
  notes: 'Payment is due within 14 days. Bank transfer or mobile money accepted.',
  items: [{ id: `line-${Date.now()}`, description: 'Social media content package', qty: 1, unitPrice: 500 }],
  taxPercent: 0,
  discount: 0,
  amountPaid: 0,
  createdAt: Date.now(),
});

const uid = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const symbolFor = (currency: Currency) => (currency === 'GHC' ? '₵' : '$');
const pdfSymbolFor = (currency: Currency) => (currency === 'GHC' ? 'GHC ' : '$');
const money = (value: number, currency: Currency) => `${symbolFor(currency)}${value.toFixed(2)}`;
const pdfMoney = (value: number, currency: Currency) => `${pdfSymbolFor(currency)}${value.toFixed(2)}`;

const safePdfText = (value: string) =>
  value.replace('₵', 'GHC ').replace(/[^\x20-\x7E\u00A1-\u00FF]/g, '?');

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of safePdfText(text).split(/\s+/)) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block">
    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
      {label}
    </span>
    {children}
  </label>
);

const inputClass =
  'w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-studio-emerald';

export const StudioInvoices: React.FC = () => {
  const [clients, setClients] = useState<Client[]>([]);
  const [serviceItems, setServiceItems] = useState<ServiceItem[]>([]);
  const [documents, setDocuments] = useState<InvoiceDoc[]>([]);
  const [draft, setDraft] = useState<InvoiceDoc>(emptyDoc);
  const [newClient, setNewClient] = useState<Omit<Client, 'id'>>({ name: '', company: '', email: '', phone: '', address: '' });
  const [newService, setNewService] = useState({ name: '', description: '', price: '' });
  const [savedFlash, setSavedFlash] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(0.72);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.clients)) setClients(parsed.clients);
        if (Array.isArray(parsed.serviceItems)) setServiceItems(parsed.serviceItems);
        if (Array.isArray(parsed.documents)) setDocuments(parsed.documents);
        if (parsed.draft && typeof parsed.draft === 'object') setDraft(parsed.draft);
      }
    } catch {
      // start fresh if storage is corrupted
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ clients, serviceItems, documents, draft }));
      if (savedFlash) {
        const timer = window.setTimeout(() => setSavedFlash(''), 2000);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // storage unavailable — documents remain usable in this session
    }
  }, [clients, serviceItems, documents, draft, savedFlash]);

  useEffect(() => {
    const node = previewRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width || 794;
      setPreviewScale(Math.min(1, Math.max(0.4, (width - 8) / 794)));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const selectedClient = clients.find((c) => c.id === draft.clientId);

  const totals = useMemo(() => {
    const subtotal = draft.items.reduce((sum, item) => sum + (Number(item.qty) || 0) * (Number(item.unitPrice) || 0), 0);
    const tax = subtotal * ((Number(draft.taxPercent) || 0) / 100);
    const total = subtotal + tax - (Number(draft.discount) || 0);
    const balance = total - (Number(draft.amountPaid) || 0);
    return { subtotal, tax, total, balance };
  }, [draft.items, draft.taxPercent, draft.discount, draft.amountPaid]);

  const patchDraft = (patch: Partial<InvoiceDoc>) => setDraft((prev) => ({ ...prev, ...patch }));

  const handleSaveDocument = () => {
    const saved: InvoiceDoc = { ...draft, id: draft.id || uid('doc'), createdAt: draft.createdAt || Date.now() };
    setDocuments((prev) => {
      const idx = prev.findIndex((d) => d.id === saved.id);
      if (idx === -1) return [saved, ...prev];
      const next = [...prev];
      next[idx] = saved;
      return next;
    });
    setDraft(saved);
    setSavedFlash('Saved to local vault');
  };

  const addClient = () => {
    if (!newClient.name.trim()) return;
    const client: Client = { ...newClient, id: uid('client') };
    setClients((prev) => [...prev, client]);
    setNewClient({ name: '', company: '', email: '', phone: '', address: '' });
    patchDraft({ clientId: client.id });
  };

  const addService = () => {
    if (!newService.name.trim()) return;
    setServiceItems((prev) => [
      ...prev,
      { id: uid('service'), name: newService.name.trim(), description: newService.description.trim(), price: Number(newService.price) || 0 },
    ]);
    setNewService({ name: '', description: '', price: '' });
  };

  const addLine = (item?: ServiceItem) => {
    patchDraft({
      items: [
        ...draft.items,
        {
          id: uid('line'),
          description: item ? `${item.name}${item.description ? ` — ${item.description}` : ''}` : '',
          qty: 1,
          unitPrice: item?.price ?? 0,
        },
      ],
    });
  };

  const patchLine = (id: string, patch: Partial<LineItem>) => {
    patchDraft({ items: draft.items.map((line) => (line.id === id ? { ...line, ...patch } : line)) });
  };

  const exportPdf = async () => {
    setIsExporting(true);
    try {
      const pdf = await PDFDocument.create();
      const page = pdf.addPage([595.28, 841.89]);
      const regular = await pdf.embedFont(StandardFonts.Helvetica);
      const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
      const emerald = rgb(0.063, 0.725, 0.506);
      const dark = rgb(0.055, 0.14, 0.12);
      const muted = rgb(0.4, 0.45, 0.44);
      const { width, height } = page.getSize();
      const left = 48;
      let y = height - 48;

      page.drawRectangle({ x: 0, y: height - 118, width, height: 118, color: dark });
      page.drawRectangle({ x: 0, y: height - 122, width, height: 4, color: emerald });
      page.drawText(safePdfText('AKB STUDIO'), { x: left, y: height - 62, size: 22, font: bold, color: rgb(1, 1, 1) });
      page.drawText(safePdfText('Creative operations · Design · Media · Strategy'), {
        x: left,
        y: height - 82,
        size: 9,
        font: regular,
        color: emerald,
      });
      const docTitle = safePdfText(draft.type === 'quote' ? 'QUOTATION' : 'INVOICE');
      page.drawText(docTitle, {
        x: width - left - bold.widthOfTextAtSize(docTitle, 24),
        y: height - 62,
        size: 24,
        font: bold,
        color: rgb(1, 1, 1),
      });
      page.drawText(safePdfText(draft.number), {
        x: width - left - regular.widthOfTextAtSize(safePdfText(draft.number), 10),
        y: height - 82,
        size: 10,
        font: regular,
        color: rgb(0.75, 0.8, 0.78),
      });

      y = height - 156;
      page.drawText(safePdfText(draft.title || (draft.type === 'quote' ? 'Quotation' : 'Invoice')), {
        x: left,
        y,
        size: 17,
        font: bold,
        color: dark,
      });

      y -= 54;
      page.drawText('BILL TO', { x: left, y, size: 8, font: bold, color: emerald });
      let clientY = y - 16;
      const clientLines = [
        selectedClient?.name || 'Client name',
        selectedClient?.company || '',
        selectedClient?.email || '',
        selectedClient?.phone || '',
        selectedClient?.address || '',
      ].filter(Boolean);
      clientLines.forEach((line) => {
        wrapText(line, regular, 10, 250).forEach((wrapped) => {
          page.drawText(wrapped, { x: left, y: clientY, size: 10, font: regular, color: dark });
          clientY -= 15;
        });
      });

      const metaX = 330;
      let metaY = y;
      const meta = [
        ['Date', draft.date],
        ['Due date', draft.dueDate],
        ['Currency', draft.currency === 'GHC' ? 'Ghana Cedis (GHC)' : 'US Dollars (USD)'],
      ];
      meta.forEach(([label, value]) => {
        page.drawText(safePdfText(label), { x: metaX, y: metaY, size: 8, font: bold, color: muted });
        page.drawText(safePdfText(value), { x: metaX + 88, y: metaY, size: 10, font: regular, color: dark });
        metaY -= 18;
      });

      y = Math.min(clientY, metaY) - 26;
      page.drawRectangle({ x: left, y: y - 4, width: width - left * 2, height: 2, color: emerald });
      y -= 26;
      page.drawText('DESCRIPTION', { x: left, y, size: 8, font: bold, color: muted });
      page.drawText('QTY', { x: 350, y, size: 8, font: bold, color: muted });
      page.drawText('UNIT', { x: 410, y, size: 8, font: bold, color: muted });
      const amountLabel = 'AMOUNT';
      page.drawText(amountLabel, { x: width - left - bold.widthOfTextAtSize(amountLabel, 8), y, size: 8, font: bold, color: muted });
      y -= 18;

      draft.items.forEach((item) => {
        const descriptionLines = wrapText(item.description || 'Service', regular, 10, 270);
        descriptionLines.forEach((line, idx) => {
          page.drawText(line, { x: left, y: y - idx * 14, size: 10, font: regular, color: dark });
        });
        page.drawText(String(item.qty || 0), { x: 350, y, size: 10, font: regular, color: dark });
        page.drawText(pdfMoney(Number(item.unitPrice) || 0, draft.currency), { x: 410, y, size: 10, font: regular, color: dark });
        const amount = pdfMoney((Number(item.qty) || 0) * (Number(item.unitPrice) || 0), draft.currency);
        page.drawText(amount, { x: width - left - regular.widthOfTextAtSize(amount, 10), y, size: 10, font: regular, color: dark });
        y -= Math.max(20, descriptionLines.length * 14 + 6);
        if (y < 190) throw new Error('Too many line items for one A4 page.');
      });

      y -= 8;
      const totalsRows: Array<[string, string, boolean]> = [
        ['Subtotal', pdfMoney(totals.subtotal, draft.currency), false],
        [`Tax (${Number(draft.taxPercent) || 0}%)`, pdfMoney(totals.tax, draft.currency), false],
        ['Discount', `-${pdfMoney(Number(draft.discount) || 0, draft.currency)}`, false],
        ['Total', pdfMoney(totals.total, draft.currency), true],
        ['Balance due', pdfMoney(totals.balance, draft.currency), true],
      ];
      totalsRows.forEach(([label, value, boldRow]) => {
        const font = boldRow ? bold : regular;
        page.drawText(safePdfText(label), { x: 350, y, size: boldRow ? 11 : 10, font, color: boldRow ? dark : muted });
        page.drawText(value, { x: width - left - font.widthOfTextAtSize(value, boldRow ? 11 : 10), y, size: boldRow ? 11 : 10, font, color: dark });
        y -= 19;
      });

      if (draft.notes.trim()) {
        y -= 16;
        page.drawText('NOTES', { x: left, y, size: 8, font: bold, color: emerald });
        y -= 16;
        wrapText(draft.notes, regular, 10, width - left * 2).forEach((line) => {
          page.drawText(line, { x: left, y, size: 10, font: regular, color: dark });
          y -= 14;
        });
      }

      page.drawLine({ start: { x: left, y: 58 }, end: { x: width - left, y: 58 }, thickness: 1, color: emerald });
      page.drawText(safePdfText('Prepared with AKB Studio OS · studio invoices'), {
        x: left,
        y: 40,
        size: 9,
        font: regular,
        color: muted,
      });

      const bytes = await pdf.save();
      downloadBlob(bytes, `${draft.number || 'document'}-${draft.type}.pdf`);
    } catch (err: any) {
      alert(err?.message || 'Could not export the PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  const exportBackup = () => {
    const data = { version: 1, exportedAt: new Date().toISOString(), clients, serviceItems, documents, draft };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `akb-studio-invoices-backup-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((text) => {
      try {
        const data = JSON.parse(text);
        if (!Array.isArray(data.clients) || !Array.isArray(data.documents)) {
          throw new Error('This file is not an AKB Studio invoices backup.');
        }
        setClients(data.clients);
        setServiceItems(Array.isArray(data.serviceItems) ? data.serviceItems : []);
        setDocuments(data.documents);
        if (data.draft) setDraft(data.draft);
        setSavedFlash('Backup restored');
      } catch (err: any) {
        alert(err?.message || 'Could not restore the backup.');
      }
    });
    e.target.value = '';
  };

  return (
    <div className="h-full overflow-y-auto p-6 select-text">
      <div className="max-w-[1500px] mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-studio-borderDark">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-studio-emerald/15 flex items-center justify-center text-studio-emerald">
              <Receipt className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Studio Invoices</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Clients, service items, quotes & invoices in GHC (₵) or USD ($) · live A4 preview · local backups
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {savedFlash && (
              <span className="flex items-center gap-1 text-[11px] text-studio-emerald">
                <CheckCircle2 className="w-3.5 h-3.5" /> {savedFlash}
              </span>
            )}
            <button onClick={() => importRef.current?.click()} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-studio-slateDark border border-slate-200 dark:border-studio-borderDark text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-studio-emerald transition-colors">
              <Upload className="w-3.5 h-3.5" /> Restore JSON
            </button>
            <input ref={importRef} type="file" accept="application/json,.json" onChange={importBackup} className="hidden" />
            <button onClick={exportBackup} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-studio-slateDark border border-slate-200 dark:border-studio-borderDark text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-studio-emerald transition-colors">
              <Download className="w-3.5 h-3.5" /> Backup JSON
            </button>
            <button onClick={exportPdf} disabled={isExporting} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover disabled:opacity-50 text-white text-xs font-bold shadow-md transition-colors">
              <Download className="w-3.5 h-3.5" /> {isExporting ? 'Exporting…' : 'Export PDF'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* EDITOR COLUMN */}
          <div className="space-y-5">
            {/* Documents */}
            <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-studio-emerald" /> Documents
                </h3>
                <button
                  onClick={() => setDraft(emptyDoc())}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-studio-emerald hover:bg-studio-emerald/10"
                >
                  <Plus className="w-3.5 h-3.5" /> New
                </button>
              </div>
              {documents.length === 0 ? (
                <p className="text-[11px] text-slate-400">No saved documents yet. Build one below and click Save.</p>
              ) : (
                <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                  {documents.map((doc) => (
                    <div key={doc.id} className="flex items-center gap-1 rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark px-2 py-1">
                      <button onClick={() => setDraft(doc)} className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-studio-emerald">
                        {doc.number} · {doc.type}
                      </button>
                      <button onClick={() => setDocuments((prev) => prev.filter((d) => d.id !== doc.id))} className="p-0.5 text-slate-400 hover:text-rose-500" title="Delete document">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Document details */}
            <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Document Details</h3>
              <div className="flex gap-2">
                {(['quote', 'invoice'] as DocType[]).map((type) => (
                  <button
                    key={type}
                    onClick={() => patchDraft({ type, number: `${type === 'quote' ? 'QUO' : 'INV'}-${draft.number.replace(/^(QUO|INV)-/, '')}` })}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold capitalize transition-colors ${
                      draft.type === type ? 'bg-studio-emerald text-white shadow-sm' : 'bg-slate-100 dark:bg-studio-dark text-slate-500 dark:text-slate-400 hover:text-studio-emerald'
                    }`}
                  >
                    {type}
                  </button>
                ))}
                {(['GHC', 'USD'] as Currency[]).map((currency) => (
                  <button
                    key={currency}
                    onClick={() => patchDraft({ currency })}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold transition-colors ${
                      draft.currency === currency ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 ring-1 ring-emerald-500/40' : 'bg-slate-100 dark:bg-studio-dark text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {currency} ({symbolFor(currency)})
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Number"><input className={inputClass} value={draft.number} onChange={(e) => patchDraft({ number: e.target.value })} /></Field>
                <Field label="Client"><select className={inputClass} value={draft.clientId} onChange={(e) => patchDraft({ clientId: e.target.value })}>
                  <option value="">— Select client —</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.company ? ` · ${c.company}` : ''}</option>)}
                </select></Field>
                <Field label="Date"><input type="date" className={inputClass} value={draft.date} onChange={(e) => patchDraft({ date: e.target.value })} /></Field>
                <Field label="Due date"><input type="date" className={inputClass} value={draft.dueDate} onChange={(e) => patchDraft({ dueDate: e.target.value })} /></Field>
              </div>
              <Field label="Title"><input className={inputClass} value={draft.title} onChange={(e) => patchDraft({ title: e.target.value })} /></Field>
              <Field label="Notes"><textarea rows={2} className={`${inputClass} resize-none`} value={draft.notes} onChange={(e) => patchDraft({ notes: e.target.value })} /></Field>
            </div>

            {/* Line items */}
            <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2"><Coins className="w-4 h-4 text-studio-emerald" /> Line Items</h3>
                <button onClick={() => addLine()} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-studio-emerald hover:bg-studio-emerald/10">
                  <Plus className="w-3.5 h-3.5" /> Add line
                </button>
              </div>
              <div className="space-y-2">
                {draft.items.map((line, idx) => (
                  <div key={line.id} className="grid grid-cols-[1fr_52px_90px_24px] gap-2 items-center">
                    <input className={inputClass} placeholder={`Item ${idx + 1}`} value={line.description} onChange={(e) => patchLine(line.id, { description: e.target.value })} />
                    <input type="number" min="0" className={inputClass} value={line.qty} onChange={(e) => patchLine(line.id, { qty: Number(e.target.value) })} />
                    <input type="number" min="0" className={inputClass} value={line.unitPrice} onChange={(e) => patchLine(line.id, { unitPrice: Number(e.target.value) })} />
                    <button onClick={() => patchDraft({ items: draft.items.filter((i) => i.id !== line.id) })} className="text-slate-400 hover:text-rose-500" title="Remove line"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-studio-borderDark">
                <Field label={`Tax %`}><input type="number" min="0" className={inputClass} value={draft.taxPercent} onChange={(e) => patchDraft({ taxPercent: Number(e.target.value) })} /></Field>
                <Field label="Discount"><input type="number" min="0" className={inputClass} value={draft.discount} onChange={(e) => patchDraft({ discount: Number(e.target.value) })} /></Field>
                <Field label="Amount paid"><input type="number" min="0" className={inputClass} value={draft.amountPaid} onChange={(e) => patchDraft({ amountPaid: Number(e.target.value) })} /></Field>
              </div>
            </div>

            {/* Clients & services */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2"><Users className="w-4 h-4 text-studio-emerald" /> Clients</h3>
                <div className="space-y-2">
                  {clients.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-studio-dark px-3 py-2 text-[11px]">
                      <button onClick={() => patchDraft({ clientId: c.id })} className={`truncate text-left flex-1 ${draft.clientId === c.id ? 'text-studio-emerald font-bold' : 'text-slate-700 dark:text-slate-200'}`}>
                        {c.name}{c.company ? ` · ${c.company}` : ''}
                      </button>
                      <button onClick={() => setClients((prev) => prev.filter((x) => x.id !== c.id))} className="text-slate-400 hover:text-rose-500"><Trash2 className="w-3 h-3" /></button>
                    </div>
                  ))}
                  {clients.length === 0 && <p className="text-[11px] text-slate-400">No clients saved yet.</p>}
                </div>
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-studio-borderDark">
                  <input className={inputClass} placeholder="Client name *" value={newClient.name} onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} />
                  <input className={inputClass} placeholder="Company" value={newClient.company} onChange={(e) => setNewClient({ ...newClient, company: e.target.value })} />
                  <input className={inputClass} placeholder="Email" value={newClient.email} onChange={(e) => setNewClient({ ...newClient, email: e.target.value })} />
                  <input className={inputClass} placeholder="Phone" value={newClient.phone} onChange={(e) => setNewClient({ ...newClient, phone: e.target.value })} />
                  <input className={inputClass} placeholder="Address" value={newClient.address} onChange={(e) => setNewClient({ ...newClient, address: e.target.value })} />
                  <button onClick={addClient} className="w-full py-2 rounded-xl bg-studio-emerald/15 hover:bg-studio-emerald/25 text-studio-emerald text-xs font-bold transition-colors">Save Client</button>
                </div>
              </div>

              <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2"><FileText className="w-4 h-4 text-studio-emerald" /> Service Items</h3>
                <div className="space-y-2">
                  {serviceItems.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-studio-dark px-3 py-2 text-[11px]">
                      <button onClick={() => addLine(s)} className="truncate text-left flex-1 text-slate-700 dark:text-slate-200 hover:text-studio-emerald" title="Add to document">
                        {s.name} · {symbolFor(draft.currency)}{s.price.toFixed(2)}
                      </button>
                      <button onClick={() => setServiceItems((prev) => prev.filter((x) => x.id !== s.id))} className="text-slate-400 hover:text-rose-500"><Trash2 className="w-3 h-3" /></button>
                    </div>
                  ))}
                  {serviceItems.length === 0 && <p className="text-[11px] text-slate-400">No service items saved yet.</p>}
                </div>
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-studio-borderDark">
                  <input className={inputClass} placeholder="Service name *" value={newService.name} onChange={(e) => setNewService({ ...newService, name: e.target.value })} />
                  <input className={inputClass} placeholder="Description" value={newService.description} onChange={(e) => setNewService({ ...newService, description: e.target.value })} />
                  <input type="number" min="0" className={inputClass} placeholder="Unit price" value={newService.price} onChange={(e) => setNewService({ ...newService, price: e.target.value })} />
                  <button onClick={addService} className="w-full py-2 rounded-xl bg-studio-emerald/15 hover:bg-studio-emerald/25 text-studio-emerald text-xs font-bold transition-colors">Save Service Item</button>
                </div>
              </div>
            </div>

            <button onClick={handleSaveDocument} className="w-full py-3 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover text-white text-sm font-bold shadow-md transition-colors flex items-center justify-center gap-2">
              <Save className="w-4 h-4" /> Save {draft.type === 'quote' ? 'Quote' : 'Invoice'}
            </button>
          </div>

          {/* LIVE A4 PREVIEW */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2">
                <FileText className="w-4 h-4 text-studio-emerald" /> Live A4 Preview
              </h3>
              <span className="text-[11px] text-slate-400">210 × 297 mm · updates as you type</span>
            </div>
            <div ref={previewRef} className="w-full overflow-hidden rounded-3xl border border-slate-200 dark:border-studio-borderDark bg-slate-200/40 dark:bg-studio-dark/70 p-2 flex justify-center">
              <div style={{ width: 794 * previewScale, height: 1123 * previewScale }} className="relative shrink-0">
                <div
                  className="absolute top-0 left-0 bg-white text-slate-900 shadow-2xl origin-top-left"
                  style={{ width: 794, minHeight: 1123, transform: `scale(${previewScale})`, padding: '56px 60px' }}
                >
                  <div className="relative -mx-[60px] -mt-[56px] mb-10 h-[122px] bg-[#0b1e1b] px-[60px] pt-[34px]">
                    <div className="absolute top-0 left-0 right-0 h-[5px] bg-studio-emerald" />
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-[28px] font-black tracking-tight text-white leading-none">AKB <span className="text-studio-emerald">STUDIO</span></div>
                        <div className="text-[11px] text-studio-emerald mt-2">Creative operations · Design · Media · Strategy</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[26px] font-black tracking-wide text-white">{draft.type === 'quote' ? 'QUOTATION' : 'INVOICE'}</div>
                        <div className="text-[11px] text-slate-300 mt-2">{draft.number}</div>
                      </div>
                    </div>
                  </div>

                  <div className="text-[22px] font-bold text-[#0b1e1b]">{draft.title || (draft.type === 'quote' ? 'Quotation' : 'Invoice')}</div>

                  <div className="mt-8 flex justify-between gap-8">
                    <div className="min-w-[240px]">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-studio-emerald mb-2">Bill to</div>
                      <div className="text-[13px] font-bold">{selectedClient?.name || 'Client name'}</div>
                      {selectedClient?.company && <div className="text-[12px] text-slate-600">{selectedClient.company}</div>}
                      {selectedClient?.email && <div className="text-[12px] text-slate-600">{selectedClient.email}</div>}
                      {selectedClient?.phone && <div className="text-[12px] text-slate-600">{selectedClient.phone}</div>}
                      {selectedClient?.address && <div className="text-[12px] whitespace-pre-wrap text-slate-600">{selectedClient.address}</div>}
                    </div>
                    <div className="text-[12px] space-y-1.5 min-w-[210px]">
                      <div className="flex justify-between gap-6"><span className="text-slate-400">Date</span><span className="font-semibold">{draft.date}</span></div>
                      <div className="flex justify-between gap-6"><span className="text-slate-400">Due date</span><span className="font-semibold">{draft.dueDate}</span></div>
                      <div className="flex justify-between gap-6"><span className="text-slate-400">Currency</span><span className="font-semibold">{draft.currency === 'GHC' ? 'Ghana Cedis (GHC)' : 'US Dollars (USD)'}</span></div>
                    </div>
                  </div>

                  <div className="mt-10 border-t-2 border-studio-emerald pt-3">
                    <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 pb-2">
                      <span className="flex-1">Description</span>
                      <span className="w-12 text-center">Qty</span>
                      <span className="w-24 text-right">Unit</span>
                      <span className="w-28 text-right">Amount</span>
                    </div>
                    {draft.items.map((line) => (
                      <div key={line.id} className="flex justify-between gap-2 py-2 border-b border-slate-100 text-[12px]">
                        <span className="flex-1 whitespace-pre-wrap">{line.description || 'Service'}</span>
                        <span className="w-12 text-center">{line.qty}</span>
                        <span className="w-24 text-right">{money(Number(line.unitPrice) || 0, draft.currency)}</span>
                        <span className="w-28 text-right font-semibold">{money((Number(line.qty) || 0) * (Number(line.unitPrice) || 0), draft.currency)}</span>
                      </div>
                    ))}
                    {draft.items.length === 0 && <div className="py-4 text-[12px] text-slate-400 text-center">No line items yet</div>}
                  </div>

                  <div className="mt-6 ml-auto w-[320px] space-y-2 text-[12px]">
                    <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>{money(totals.subtotal, draft.currency)}</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Tax ({Number(draft.taxPercent) || 0}%)</span><span>{money(totals.tax, draft.currency)}</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Discount</span><span>-{money(Number(draft.discount) || 0, draft.currency)}</span></div>
                    <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-[14px]"><span>Total</span><span className="text-studio-emerald">{money(totals.total, draft.currency)}</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Amount paid</span><span>{money(Number(draft.amountPaid) || 0, draft.currency)}</span></div>
                    <div className="flex justify-between border-t-2 border-studio-emerald pt-2 font-bold"><span>Balance due</span><span>{money(totals.balance, draft.currency)}</span></div>
                  </div>

                  {draft.notes && (
                    <div className="mt-10">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-studio-emerald mb-2">Notes</div>
                      <div className="text-[12px] whitespace-pre-wrap text-slate-600">{draft.notes}</div>
                    </div>
                  )}

                  <div className="absolute left-[60px] right-[60px] bottom-[40px] border-t border-studio-emerald pt-3 flex justify-between text-[10px] text-slate-400">
                    <span>Prepared with AKB Studio OS</span>
                    <span>studio invoices</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
