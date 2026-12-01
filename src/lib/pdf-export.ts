export interface PageImage {
  jpeg: ArrayBuffer;
  /** Page size in PDF points, so the saved document keeps the original paper format. */
  width: number;
  height: number;
}

export async function buildPdfFromImages(pages: Array<PageImage>): Promise<Blob> {
  // Loaded on demand: only needed at the moment the user saves as PDF.
  const { PDFDocument } = await import("pdf-lib");
  const output = await PDFDocument.create();
  const images = await Promise.all(pages.map((page) => output.embedJpg(page.jpeg)));
  pages.forEach((page, index) => {
    const image = images[index];
    if (image === undefined) {
      return;
    }
    const sheet = output.addPage([page.width, page.height]);
    sheet.drawImage(image, { x: 0, y: 0, width: page.width, height: page.height });
  });
  const bytes = await output.save();
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}
