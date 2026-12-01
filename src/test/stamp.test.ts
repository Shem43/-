import { describe, expect, it } from "vitest";
import { clampStampWidth, createStamp, exportFileName, stampBoxOnPage } from "@/lib/stamp";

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
  it("saves a one-page document as PNG under the PDF's name", () => {
    expect(exportFileName("Заявка 12.pdf", 1, 1)).toBe("Заявка 12.png");
  });

  it("numbers the pages of a longer document", () => {
    expect(exportFileName("Заявка.PDF", 2, 3)).toBe("Заявка-str-2.png");
  });
});
