import { PDFDocument } from 'pdf-lib';

export async function mergePdfFiles(buffers: Array<{ name: string; buffer: ArrayBuffer }>): Promise<Uint8Array> {
  const mergedPdf = await PDFDocument.create();

  for (const file of buffers) {
    const srcDoc = await PDFDocument.load(file.buffer);
    const copiedPages = await mergedPdf.copyPages(srcDoc, srcDoc.getPageIndices());
    copiedPages.forEach((page) => mergedPdf.addPage(page));
  }

  return await mergedPdf.save();
}

export async function splitPdfFile(
  buffer: ArrayBuffer,
  selectedPages: number[] // 1-indexed
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(buffer);
  const newPdf = await PDFDocument.create();

  const zeroIndexed = selectedPages
    .map((p) => p - 1)
    .filter((p) => p >= 0 && p < srcDoc.getPageCount());

  const copiedPages = await newPdf.copyPages(srcDoc, zeroIndexed);
  copiedPages.forEach((page) => newPdf.addPage(page));

  return await newPdf.save();
}

export async function imagesToPdf(
  images: Array<{ name: string; buffer: ArrayBuffer; mimeType: string }>
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();

  for (const img of images) {
    let embeddedImage;
    if (img.mimeType.includes('png')) {
      embeddedImage = await pdfDoc.embedPng(img.buffer);
    } else {
      embeddedImage = await pdfDoc.embedJpg(img.buffer);
    }

    const { width, height } = embeddedImage.scale(1);
    const page = pdfDoc.addPage([width, height]);
    page.drawImage(embeddedImage, {
      x: 0,
      y: 0,
      width,
      height,
    });
  }

  return await pdfDoc.save();
}

export async function getPdfPageCount(buffer: ArrayBuffer): Promise<number> {
  try {
    const doc = await PDFDocument.load(buffer);
    return doc.getPageCount();
  } catch {
    return 0;
  }
}

export function downloadBlob(data: Uint8Array, filename: string, mime: string = 'application/pdf') {
  const blob = new Blob([data.buffer as ArrayBuffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
