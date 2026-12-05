import { beforeAll, describe, expect, it } from "vitest";
import * as pureimage from "../src/index.js";
import type { Bitmap } from "../src/index.js";

const FONT_DIR = "test/unit/fixtures/fonts";
const REGULAR = `${FONT_DIR}/SourceSansPro-Regular.ttf`;
const ITALIC = `${FONT_DIR}/SourceSansPro-Italic.ttf`;
const CJK = `${FONT_DIR}/CJKFallback-Subset.otf`;

beforeAll(() => {
  pureimage.registerFont(REGULAR, "Fallback Regular").loadSync();
  pureimage.registerFont(ITALIC, "Fallback Italic").loadSync();
  pureimage.registerFont(CJK, "Fallback CJK").loadSync();
});

function canvas(width = 360, height = 180) {
  const image = pureimage.make(width, height);
  const ctx = image.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  return { image, ctx };
}

function byteMismatches(
  actual: Bitmap,
  expected: Bitmap,
  x0 = 0,
  y0 = 0,
  x1 = actual.width,
  y1 = actual.height,
): number {
  let mismatches = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (actual.width * y + x) * 4;
      const j = (expected.width * y + x) * 4;
      for (let channel = 0; channel < 4; channel++) {
        if (actual.data[i + channel] !== expected.data[j + channel]) mismatches++;
      }
    }
  }
  return mismatches;
}

function darkPixels(image: Bitmap, x0: number, y0: number, x1: number, y1: number): number {
  let count = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (image.getPixelRGBA_separate(x, y)[0] < 128) count++;
    }
  }
  return count;
}

describe("font fallback with stable line metrics", () => {
  it("keeps the primary font's vertical metrics when Han glyphs use another font", () => {
    const { ctx } = canvas();
    ctx.font = "24px 'Fallback Regular'";
    const english = ctx.measureText("English");
    const mixed = ctx.measureText("English 中文按钮");

    for (const key of [
      "fontBoundingBoxAscent",
      "fontBoundingBoxDescent",
      "emHeightAscent",
      "emHeightDescent",
      "hangingBaseline",
      "alphabeticBaseline",
      "ideographicBaseline",
    ] as const) {
      expect(mixed[key], key).toBe(english[key]);
    }

    for (const baseline of [
      "alphabetic",
      "top",
      "hanging",
      "middle",
      "ideographic",
      "bottom",
    ] as const) {
      ctx.textBaseline = baseline;
      const englishAtBaseline = ctx.measureText("English");
      const mixedAtBaseline = ctx.measureText("English 中文按钮");
      for (const key of [
        "fontBoundingBoxAscent",
        "fontBoundingBoxDescent",
        "emHeightAscent",
        "emHeightDescent",
        "hangingBaseline",
        "alphabeticBaseline",
        "ideographicBaseline",
      ] as const) {
        expect(mixedAtBaseline[key], `${baseline}:${key}`).toBe(englishAtBaseline[key]);
      }
    }
    ctx.textBaseline = "alphabetic";

    const regularPrefix = ctx.measureText("English ").width;
    expect(mixed.width).toBeCloseTo(regularPrefix + 4 * 24, 6);

    ctx.font = "24px 'Fallback Regular', 'Fallback CJK'";
    const listedFamily = ctx.measureText("English 中文按钮");
    expect(listedFamily.fontBoundingBoxAscent).toBe(english.fontBoundingBoxAscent);
    expect(listedFamily.fontBoundingBoxDescent).toBe(english.fontBoundingBoxDescent);
    expect(listedFamily.width).toBeCloseTo(mixed.width, 10);

    ctx.font = "24px 'Fallback CJK'";
    const cjkOnly = ctx.measureText("中文按钮");
    expect(cjkOnly.fontBoundingBoxAscent).toBeCloseTo(1160 * 24 / 1000, 5);
    expect(english.fontBoundingBoxAscent).toBeCloseTo(984 * 24 / 1000, 5);
    expect(cjkOnly.fontBoundingBoxAscent).not.toBe(english.fontBoundingBoxAscent);
  });

  it("uses fallback outlines for missing characters and preserves the Latin prefix pixels", () => {
    const mixed = canvas(220, 110);
    mixed.ctx.fillStyle = "#000000";
    mixed.ctx.font = "24px 'Fallback Regular'";
    mixed.ctx.fillText("A中", 10, 75);

    const latinOnly = canvas(220, 110);
    latinOnly.ctx.fillStyle = "#000000";
    latinOnly.ctx.font = "24px 'Fallback Regular'";
    latinOnly.ctx.fillText("A", 10, 75);

    // The Latin prefix occupies only the first glyph advance; the fallback run starts after it.
    expect(byteMismatches(mixed.image, latinOnly.image, 0, 0, 24, 110)).toBe(0);
    expect(darkPixels(mixed.image, 24, 45, 58, 90)).toBeGreaterThan(30);

    const expected = canvas(220, 110);
    expected.ctx.fillStyle = "#000000";
    expected.ctx.font = "24px 'Fallback Regular'";
    expected.ctx.fillText("A", 10, 75);
    expected.ctx.font = "24px 'Fallback CJK'";
    expected.ctx.fillText("中", 10 + (544 * 24) / 1000, 75);

    // The mixed line is the same glyph sources at the same pen positions, assembled in one fill.
    expect(byteMismatches(mixed.image, expected.image, 20, 40, 70, 95)).toBe(0);
  });

  it("does not move a later button when a Chinese fallback glyph is present", () => {
    function renderButtonRow(label: string) {
      const image = pureimage.make(340, 190);
      const ctx = image.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, image.width, image.height);

      ctx.fillStyle = "#111111";
      ctx.font = "20px 'Fallback Regular'";
      const metrics = ctx.measureText(label);
      const baselineY = 36;
      ctx.fillText(label, 12, baselineY);

      const buttonY = Math.round(baselineY + metrics.fontBoundingBoxDescent + 10);
      ctx.fillStyle = "#2563eb";
      ctx.fillRect(12, buttonY, 132, 38);
      ctx.fillStyle = "#ffffff";
      ctx.font = "16px 'Fallback Regular'";
      ctx.fillText("Button", 24, buttonY + 25);
      return { image, buttonY };
    }

    const english = renderButtonRow("English");
    const withChinese = renderButtonRow("English 中文按钮");
    expect(withChinese.buttonY).toBe(english.buttonY);
    expect(byteMismatches(english.image, withChinese.image, 0, english.buttonY, 340, 190)).toBe(0);
  });

  it("keeps the specified italic primary font for its Latin text", () => {
    const italicOnly = canvas(260, 110);
    italicOnly.ctx.fillStyle = "#000000";
    italicOnly.ctx.font = "italic 24px 'Fallback Italic'";
    italicOnly.ctx.fillText("Italic", 10, 75);

    const mixed = canvas(260, 110);
    mixed.ctx.fillStyle = "#000000";
    mixed.ctx.font = "italic 24px 'Fallback Italic'";
    mixed.ctx.fillText("Italic 中文", 10, 75);

    const prefixWidth = italicOnly.ctx.measureText("Italic ").width;
    const prefixEnd = Math.ceil(10 + prefixWidth);
    expect(prefixEnd).toBeLessThan(130);
    expect(byteMismatches(italicOnly.image, mixed.image, 0, 0, prefixEnd, 110)).toBe(0);

    const italicMetrics = mixed.ctx.measureText("Italic 中文");
    const latinMetrics = mixed.ctx.measureText("Italic");
    expect(italicMetrics.fontBoundingBoxAscent).toBe(latinMetrics.fontBoundingBoxAscent);
    expect(italicMetrics.fontBoundingBoxDescent).toBe(latinMetrics.fontBoundingBoxDescent);
  });

  it("includes letter spacing around fallback glyphs", () => {
    const { ctx } = canvas(300, 100);
    ctx.font = "20px 'Fallback Regular'";
    ctx.letterSpacing = "2px";
    expect(ctx.measureText("A中").width).toBeCloseTo(10.88 + 20 + 4, 6);
    expect(() => ctx.fillText("A中", 10, 60)).not.toThrow();
  });
});
