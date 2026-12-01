import { describe, expect, it } from "vitest";
import {
  clampStampWidth,
  createStamp,
  jpegFileName,
  pagesWithStamps,
  stampBoxOnPage,
  stampedPdfFileName,
} from "@/lib/stamp";

describe("stamp placement", () => {
  it("lands on the saved image where it sits on the page", () => {
    const stamp = { ...createStamp(1, 1), centerX: 0.5, centerY: 0.25, width: 0.2 };
    expect(stampBoxOnPage(stamp, 1800, 2400, 0.5)).toEqual({
      centerX: 900,
      centerY: 600,
      width: 360,
      height: 180,
    });
  });

  it("keeps the stamp size within the page", () => {
    expect(clampStampWidth(3)).toBe(1);
    expect(clampStampWidth(0)).toBe(0.05);
  });
});

describe("saved file name", () => {
  it("saves a one-page document as JPEG under the PDF's name", () => {
    expect(jpegFileName("Заявка 12.pdf", 1, 1)).toBe("Заявка 12.jpg");
  });

  it("numbers the JPEG pages of a longer document", () => {
    expect(jpegFileName("Заявка.PDF", 2, 3)).toBe("Заявка-стр-2.jpg");
  });

  it("saves the stamped PDF under a different name than the upload", () => {
    expect(stampedPdfFileName("Заявка 12.pdf")).toBe("Заявка 12-с-печатью.pdf");
  });
});

describe("stamped pages", () => {
  it("lists only the pages a stamp was placed on", () => {
    expect(pagesWithStamps([])).toEqual([]);
    expect(pagesWithStamps([createStamp(1, 5), createStamp(2, 1), createStamp(3, 5)])).toEqual([
      1, 5,
    ]);
  });
});
