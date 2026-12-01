import type { PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

/** Width in pixels every page is drawn at, so the saved document stays sharp when printed. */
const PAGE_PIXEL_WIDTH = 1800;

/** Page size in PDF points. */
export interface PageSize {
  width: number;
  height: number;
}

export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  // Loaded on demand: the library needs a browser and must stay out of the server render.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const data = await file.arrayBuffer();
  return pdfjs.getDocument({ data }).promise;
}

export async function renderPdfPage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
): Promise<PageSize> {
  const page = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: PAGE_PIXEL_WIDTH / baseViewport.width });
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return { width: baseViewport.width, height: baseViewport.height };
}
