export interface CompressResult {
  blob: Blob;
  width: number;
  height: number;
  quality: number;
  sizeBytes: number;
}

async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      // fall through to HTMLImageElement
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function dimensions(image: ImageBitmap | HTMLImageElement): { width: number; height: number } {
  if (image instanceof HTMLImageElement) {
    return { width: image.naturalWidth, height: image.naturalHeight };
  }
  return { width: image.width, height: image.height };
}

function toBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Canvas encoding failed.'))),
      mime,
      quality
    );
  });
}

export async function compressImageToExactKB(
  file: File,
  targetKB: number,
  format: 'jpeg' | 'webp'
): Promise<CompressResult> {
  if (!Number.isFinite(targetKB) || targetKB <= 0) {
    throw new Error('Enter a target size in kilobytes greater than zero.');
  }

  const targetBytes = Math.floor(targetKB * 1024);
  const image = await loadImage(file);
  const source = dimensions(image);
  if (!source.width || !source.height) throw new Error('Could not read the selected image.');

  const mime = format === 'webp' ? 'image/webp' : 'image/jpeg';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');

  let lastError = '';
  for (const scale of [1, 0.92, 0.84, 0.75, 0.66, 0.58, 0.5, 0.42, 0.34, 0.26]) {
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image as CanvasImageSource, 0, 0, canvas.width, canvas.height);

    let best: Blob | null = null;
    let bestQuality = 0;
    let low = 0.02;
    let high = 1;

    for (let i = 0; i < 16; i++) {
      const quality = (low + high) / 2;
      let blob: Blob;
      try {
        blob = await toBlob(canvas, mime, quality);
      } catch (err: any) {
        lastError = err?.message || String(err);
        break;
      }
      if (blob.size <= targetBytes) {
        best = blob;
        bestQuality = quality;
        low = quality;
      } else {
        high = quality;
      }
    }

    if (best) {
      return {
        blob: best,
        width: canvas.width,
        height: canvas.height,
        quality: bestQuality,
        sizeBytes: best.size,
      };
    }
  }

  throw new Error(
    lastError ||
      `Could not reach ${targetKB} KB. Try a larger target size or a different format.`
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
