import React, { useState, useRef } from 'react';
import {
  FileText,
  Upload,
  Files,
  Scissors,
  Image as ImageIcon,
  Minimize2,
  Download,
  Trash2,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { mergePdfFiles, splitPdfFile, imagesToPdf, getPdfPageCount, downloadBlob } from '../utils/pdf';
import { compressImageToExactKB, formatBytes, CompressResult } from '../utils/image';

export const OfflinePdfSuite: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'merge' | 'split' | 'images' | 'compress' | 'jpg-to-pdf'>('merge');

  // Merge state
  const [mergeFiles, setMergeFiles] = useState<Array<{ name: string; buffer: ArrayBuffer; size: number }>>([]);
  const [isMerging, setIsMerging] = useState(false);

  // Split state
  const [splitFile, setSplitFile] = useState<{ name: string; buffer: ArrayBuffer; pageCount: number } | null>(null);
  const [pageRange, setPageRange] = useState('1');
  const [isSplitting, setIsSplitting] = useState(false);

  // Images state
  const [imageFiles, setImageFiles] = useState<Array<{ name: string; buffer: ArrayBuffer; mimeType: string; preview: string }>>([]);
  const [isConvertingImages, setIsConvertingImages] = useState(false);

  // Exact-KB image compression state
  const [compressFile, setCompressFile] = useState<File | null>(null);
  const [compressPreview, setCompressPreview] = useState('');
  const [targetKB, setTargetKB] = useState('200');
  const [compressFormat, setCompressFormat] = useState<'jpeg' | 'webp'>('jpeg');
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressResult, setCompressResult] = useState<CompressResult | null>(null);
  const [compressError, setCompressError] = useState('');

  // JPG → PDF state
  const [jpgFiles, setJpgFiles] = useState<Array<{ name: string; buffer: ArrayBuffer; mimeType: string; preview: string }>>([]);
  const [isConvertingJpg, setIsConvertingJpg] = useState(false);

  const mergeInputRef = useRef<HTMLInputElement>(null);
  const splitInputRef = useRef<HTMLInputElement>(null);
  const imagesInputRef = useRef<HTMLInputElement>(null);
  const compressInputRef = useRef<HTMLInputElement>(null);
  const jpgInputRef = useRef<HTMLInputElement>(null);

  // Handle Merge file addition
  const handleMergeFilesAdded = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const newItems: Array<{ name: string; buffer: ArrayBuffer; size: number }> = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const buffer = await f.arrayBuffer();
      newItems.push({ name: f.name, buffer, size: f.size });
    }
    setMergeFiles((prev) => [...prev, ...newItems]);
  };

  const handleRunMerge = async () => {
    if (mergeFiles.length < 2) return;
    setIsMerging(true);
    try {
      const mergedBytes = await mergePdfFiles(mergeFiles);
      downloadBlob(mergedBytes, 'AKB_Studio_Merged_Document.pdf');
    } catch (err) {
      console.error('Merge error:', err);
      alert('Failed to merge PDFs. Please make sure the files are valid.');
    } finally {
      setIsMerging(false);
    }
  };

  // Handle Split file
  const handleSplitFileAdded = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    const pageCount = await getPdfPageCount(buffer);
    setSplitFile({ name: file.name, buffer, pageCount });
    setPageRange(pageCount > 1 ? `1-${Math.min(2, pageCount)}` : '1');
  };

  const handleRunSplit = async () => {
    if (!splitFile) return;
    setIsSplitting(true);
    try {
      const pagesToExtract: number[] = [];
      const parts = pageRange.split(',').map((p) => p.trim());
      for (const part of parts) {
        if (part.includes('-')) {
          const [startStr, endStr] = part.split('-');
          const start = parseInt(startStr, 10);
          const end = parseInt(endStr, 10);
          if (!isNaN(start) && !isNaN(end)) {
            for (let i = start; i <= end; i++) {
              pagesToExtract.push(i);
            }
          }
        } else {
          const num = parseInt(part, 10);
          if (!isNaN(num)) pagesToExtract.push(num);
        }
      }

      const splitBytes = await splitPdfFile(splitFile.buffer, pagesToExtract);
      downloadBlob(splitBytes, `Split_${splitFile.name}`);
    } catch (err) {
      console.error('Split error:', err);
      alert('Failed to extract PDF pages.');
    } finally {
      setIsSplitting(false);
    }
  };

  // Handle Images
  const handleImagesAdded = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const newItems: Array<{ name: string; buffer: ArrayBuffer; mimeType: string; preview: string }> = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const buffer = await f.arrayBuffer();
      const preview = URL.createObjectURL(f);
      newItems.push({ name: f.name, buffer, mimeType: f.type, preview });
    }
    setImageFiles((prev) => [...prev, ...newItems]);
  };

  const handleRunImagesToPdf = async () => {
    if (imageFiles.length === 0) return;
    setIsConvertingImages(true);
    try {
      const pdfBytes = await imagesToPdf(imageFiles);
      downloadBlob(pdfBytes, 'AKB_Studio_Photo_Collection.pdf');
    } catch (err) {
      console.error('Images to PDF error:', err);
      alert('Failed to convert images to PDF.');
    } finally {
      setIsConvertingImages(false);
    }
  };

  const downloadFile = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Handle Exact-KB compression
  const handleCompressFileAdded = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (compressPreview) URL.revokeObjectURL(compressPreview);
    setCompressFile(file);
    setCompressPreview(URL.createObjectURL(file));
    setCompressResult(null);
    setCompressError('');
  };

  const handleRunCompress = async () => {
    if (!compressFile) return;
    setIsCompressing(true);
    setCompressError('');
    setCompressResult(null);
    try {
      const result = await compressImageToExactKB(compressFile, Number(targetKB), compressFormat);
      setCompressResult(result);
      const ext = compressFormat === 'webp' ? 'webp' : 'jpg';
      const base = compressFile.name.replace(/\.[^.]+$/, '');
      downloadFile(result.blob, `${base}-${targetKB}kb.${ext}`);
    } catch (err: any) {
      const message = err?.message || 'Compression failed.';
      setCompressError(message);
    } finally {
      setIsCompressing(false);
    }
  };

  // Handle JPG → PDF
  const handleJpgFilesAdded = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const newItems: Array<{ name: string; buffer: ArrayBuffer; mimeType: string; preview: string }> = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (!/jpeg|jpg/i.test(f.type)) continue;
      newItems.push({
        name: f.name,
        buffer: await f.arrayBuffer(),
        mimeType: f.type,
        preview: URL.createObjectURL(f),
      });
    }
    setJpgFiles((prev) => [...prev, ...newItems]);
  };

  const handleRunJpgToPdf = async () => {
    if (jpgFiles.length === 0) return;
    setIsConvertingJpg(true);
    try {
      const pdfBytes = await imagesToPdf(jpgFiles);
      downloadBlob(pdfBytes, 'AKB_Studio_JPG_Collection.pdf');
    } catch (err) {
      console.error('JPG to PDF error:', err);
      alert('Failed to convert JPG images to PDF.');
    } finally {
      setIsConvertingJpg(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-8 select-text">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 dark:bg-rose-500/20 flex items-center justify-center text-rose-500">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Offline PDF Suite</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                100% private, client-side PDF manipulation powered by <span className="font-mono text-studio-emerald">pdf-lib</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-studio-emerald text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" />
            <span>Zero Cloud Uploads</span>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="flex gap-2 p-1.5 rounded-2xl bg-slate-200/60 dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark">
          {[
            { id: 'merge', label: 'Merge PDFs', icon: Files },
            { id: 'split', label: 'Split / Extract Pages', icon: Scissors },
            { id: 'images', label: 'Images to PDF', icon: ImageIcon },
            { id: 'compress', label: 'Image → Exact KB', icon: Minimize2 },
            { id: 'jpg-to-pdf', label: 'JPG to PDF', icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-white dark:bg-studio-emerald text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* MERGE TAB */}
        {activeTab === 'merge' && (
          <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-md space-y-4">
            <div
              onClick={() => mergeInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 dark:border-studio-borderDark hover:border-studio-emerald dark:hover:border-studio-emerald rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 dark:bg-studio-dark/50 transition-colors"
            >
              <Files className="w-10 h-10 text-studio-emerald mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Click or drop PDF files here to merge
              </p>
              <p className="text-xs text-slate-400 mt-1">Select 2 or more PDF documents</p>
              <input
                ref={mergeInputRef}
                type="file"
                multiple
                accept="application/pdf"
                onChange={handleMergeFilesAdded}
                className="hidden"
              />
            </div>

            {mergeFiles.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase px-1">
                  <span>Selected Documents ({mergeFiles.length})</span>
                  <button
                    onClick={() => setMergeFiles([])}
                    className="text-rose-500 hover:underline"
                  >
                    Clear All
                  </button>
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {mergeFiles.map((file, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-studio-dark/60 border border-slate-200 dark:border-studio-borderDark/40 text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="w-5 h-5 rounded-full bg-studio-emerald/20 text-studio-emerald font-bold flex items-center justify-center text-[10px]">
                          {idx + 1}
                        </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {file.name}
                        </span>
                      </div>
                      <button
                        onClick={() => setMergeFiles(mergeFiles.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-500 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  onClick={handleRunMerge}
                  disabled={mergeFiles.length < 2 || isMerging}
                  className="w-full mt-4 py-3 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover text-white font-semibold text-sm shadow-md disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isMerging ? 'Merging Documents...' : 'Merge & Download PDF'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* SPLIT TAB */}
        {activeTab === 'split' && (
          <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-md space-y-4">
            <div
              onClick={() => splitInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 dark:border-studio-borderDark hover:border-studio-emerald dark:hover:border-studio-emerald rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 dark:bg-studio-dark/50 transition-colors"
            >
              <Scissors className="w-10 h-10 text-studio-emerald mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {splitFile ? splitFile.name : 'Click to select a PDF to extract pages'}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {splitFile ? `Total Pages: ${splitFile.pageCount}` : 'Select single PDF file'}
              </p>
              <input
                ref={splitInputRef}
                type="file"
                accept="application/pdf"
                onChange={handleSplitFileAdded}
                className="hidden"
              />
            </div>

            {splitFile && (
              <div className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pages to Extract (e.g. 1-3, 5)
                  </label>
                  <input
                    type="text"
                    value={pageRange}
                    onChange={(e) => setPageRange(e.target.value)}
                    placeholder="1-3, 5"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark focus:outline-none focus:ring-2 focus:ring-studio-emerald text-slate-800 dark:text-slate-100 font-mono"
                  />
                </div>

                <button
                  onClick={handleRunSplit}
                  disabled={isSplitting}
                  className="w-full py-3 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover text-white font-semibold text-sm shadow-md disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isSplitting ? 'Extracting Pages...' : 'Extract & Download PDF'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* IMAGES TO PDF TAB */}
        {activeTab === 'images' && (
          <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-md space-y-4">
            <div
              onClick={() => imagesInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 dark:border-studio-borderDark hover:border-studio-emerald dark:hover:border-studio-emerald rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 dark:bg-studio-dark/50 transition-colors"
            >
              <ImageIcon className="w-10 h-10 text-studio-emerald mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Click or drop JPG / PNG images to convert into a PDF
              </p>
              <p className="text-xs text-slate-400 mt-1">Multi-image portfolio or document conversion</p>
              <input
                ref={imagesInputRef}
                type="file"
                multiple
                accept="image/png, image/jpeg, image/jpg"
                onChange={handleImagesAdded}
                className="hidden"
              />
            </div>

            {imageFiles.length > 0 && (
              <div className="space-y-3">
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-3 max-h-56 overflow-y-auto p-1">
                  {imageFiles.map((img, idx) => (
                    <div key={idx} className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-studio-borderDark">
                      <img src={img.preview} alt="" className="w-full h-20 object-cover" />
                      <button
                        onClick={() => setImageFiles(imageFiles.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 p-1 rounded-md bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  onClick={handleRunImagesToPdf}
                  disabled={isConvertingImages}
                  className="w-full py-3 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover text-white font-semibold text-sm shadow-md disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isConvertingImages ? 'Compiling PDF...' : `Convert ${imageFiles.length} Images to PDF`}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* IMAGE → EXACT KB TAB */}
        {activeTab === 'compress' && (
          <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-md space-y-4">
            <div className="flex items-start gap-3 p-3 rounded-2xl bg-studio-emerald/10 border border-studio-emerald/20">
              <Minimize2 className="w-5 h-5 text-studio-emerald shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Offline exact-size image compressor</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Repeatedly encodes locally in your browser until the file fits your target size — no uploads, no network.
                </p>
              </div>
            </div>

            <div
              onClick={() => compressInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 dark:border-studio-borderDark hover:border-studio-emerald dark:hover:border-studio-emerald rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 dark:bg-studio-dark/50 transition-colors"
            >
              <ImageIcon className="w-10 h-10 text-studio-emerald mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {compressFile ? compressFile.name : 'Click to select a JPG, PNG, or WebP image'}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {compressFile
                  ? `Original size: ${formatBytes(compressFile.size)}`
                  : 'Images are processed entirely on this device'}
              </p>
              <input
                ref={compressInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/jpg"
                onChange={handleCompressFileAdded}
                className="hidden"
              />
            </div>

            {compressFile && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Target Size (KB)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20000"
                    value={targetKB}
                    onChange={(e) => setTargetKB(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark focus:outline-none focus:ring-2 focus:ring-studio-emerald text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Output Format
                  </label>
                  <select
                    value={compressFormat}
                    onChange={(e) => setCompressFormat(e.target.value as 'jpeg' | 'webp')}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-studio-dark border border-slate-200 dark:border-studio-borderDark focus:outline-none focus:ring-2 focus:ring-studio-emerald text-slate-800 dark:text-slate-100"
                  >
                    <option value="jpeg">JPEG (.jpg)</option>
                    <option value="webp">WebP (.webp)</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    onClick={handleRunCompress}
                    disabled={isCompressing || !targetKB || Number(targetKB) <= 0}
                    className="w-full py-2.5 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover disabled:opacity-50 text-white font-semibold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    {isCompressing ? 'Compressing…' : 'Compress & Download'}
                  </button>
                </div>
              </div>
            )}

            {compressError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 px-3 py-2 text-xs text-rose-500">
                {compressError}
              </div>
            )}

            {compressResult && (
              <div className="rounded-2xl border border-studio-emerald/30 bg-studio-emerald/5 p-4 flex flex-wrap items-center gap-4">
                <img src={compressPreview} alt="" className="w-20 h-20 object-cover rounded-xl border border-studio-borderDark" />
                <div className="flex-1 min-w-[180px] text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <div className="font-bold text-studio-emerald">Compression complete</div>
                  <div>Output: {formatBytes(compressResult.sizeBytes)} ({compressResult.width}×{compressResult.height})</div>
                  <div>Encoding quality: {(compressResult.quality * 100).toFixed(1)}%</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* JPG TO PDF TAB */}
        {activeTab === 'jpg-to-pdf' && (
          <div className="rounded-3xl bg-white dark:bg-studio-cardDark border border-slate-200 dark:border-studio-borderDark p-6 shadow-md space-y-4">
            <div
              onClick={() => jpgInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 dark:border-studio-borderDark hover:border-studio-emerald dark:hover:border-studio-emerald rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 dark:bg-studio-dark/50 transition-colors"
            >
              <FileText className="w-10 h-10 text-studio-emerald mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Click to select JPG / JPEG photos for a PDF
              </p>
              <p className="text-xs text-slate-400 mt-1">Each photo becomes one page, preserving full resolution</p>
              <input
                ref={jpgInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/jpg"
                onChange={handleJpgFilesAdded}
                className="hidden"
              />
            </div>

            {jpgFiles.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase px-1">
                  <span>Selected JPGs ({jpgFiles.length})</span>
                  <button onClick={() => setJpgFiles([])} className="text-rose-500 hover:underline">
                    Clear All
                  </button>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-3 max-h-56 overflow-y-auto p-1">
                  {jpgFiles.map((img, idx) => (
                    <div key={idx} className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-studio-borderDark">
                      <img src={img.preview} alt="" className="w-full h-20 object-cover" />
                      <button
                        onClick={() => setJpgFiles(jpgFiles.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 p-1 rounded-md bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  onClick={handleRunJpgToPdf}
                  disabled={isConvertingJpg}
                  className="w-full py-3 rounded-xl bg-studio-emerald hover:bg-studio-emeraldHover disabled:opacity-50 text-white font-semibold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {isConvertingJpg ? 'Building PDF…' : `Convert ${jpgFiles.length} JPG${jpgFiles.length === 1 ? '' : 's'} to PDF`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
