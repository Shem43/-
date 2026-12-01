export interface Stamp {
  id: number;
  page: number;
  /** Centre of the stamp, as a share of the page width and height (0..1). */
  centerX: number;
  centerY: number;
  /** Stamp width as a share of the page width. */
  width: number;
  /** Degrees, clockwise. */
  rotation: number;
  /** 0..1 */
  opacity: number;
}

export interface StampBox {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

export const MIN_STAMP_WIDTH = 0.05;
export const MAX_STAMP_WIDTH = 1;

export function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function clampStampWidth(value: number): number {
  return Math.min(MAX_STAMP_WIDTH, Math.max(MIN_STAMP_WIDTH, value));
}

// Where the stamp lands on a page of the given pixel size; imageRatio is image height / width.
export function stampBoxOnPage(
  stamp: Stamp,
  pageWidth: number,
  pageHeight: number,
  imageRatio: number,
): StampBox {
  const width = stamp.width * pageWidth;
  return {
    centerX: stamp.centerX * pageWidth,
    centerY: stamp.centerY * pageHeight,
    width,
    height: width * imageRatio,
  };
}

export function createStamp(id: number, page: number): Stamp {
  return { id, page, centerX: 0.72, centerY: 0.8, width: 0.24, rotation: 0, opacity: 1 };
}

export type SaveFormat = "pdf" | "jpeg";

function baseName(pdfName: string): string {
  const base = pdfName.replace(/\.pdf$/iu, "");
  return base === "" ? "заявка" : base;
}

// Name of a page saved as a JPEG picture.
export function jpegFileName(pdfName: string, page: number, pageCount: number): string {
  if (pageCount > 1) {
    return `${baseName(pdfName)}-стр-${String(page)}.jpg`;
  }
  return `${baseName(pdfName)}.jpg`;
}

// The stamped PDF never takes the original name, so it cannot overwrite the upload.
export function stampedPdfFileName(pdfName: string): string {
  return `${baseName(pdfName)}-с-печатью.pdf`;
}

// Pages that will be saved with at least one stamp, in reading order.
export function pagesWithStamps(stamps: Array<Stamp>): Array<number> {
  const pages = [...new Set(stamps.map((stamp) => stamp.page))];
  pages.sort((a, b) => a - b);
  return pages;
}
