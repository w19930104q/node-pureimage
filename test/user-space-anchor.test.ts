import { describe, expect, it } from "vitest";
import * as pureimage from "../src/index.js";

const RED = 0xff0000ff;
const BLUE = 0x0000ffff;
const BACKGROUND = 0x202030ff;

function checkerTile(size = 8, block = 4): pureimage.Bitmap {
  const tile = pureimage.make(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const red = (Math.floor(x / block) + Math.floor(y / block)) % 2 === 0;
      tile.setPixelRGBA(x, y, red ? RED : BLUE);
    }
  }
  return tile;
}

function renderCardFill(style: pureimage.CanvasGradient | pureimage.CanvasPattern, tx: number, ty: number) {
  const image = pureimage.make(220, 240);
  const ctx = image.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#202030";
  ctx.fillRect(0, 0, image.width, image.height);

  ctx.save();
  ctx.translate(60 + tx, 50 + ty);
  ctx.beginPath();
  ctx.rect(0, 0, 80, 120);
  ctx.clip();
  ctx.fillStyle = style;
  ctx.fillRect(0, 0, 80, 120);
  ctx.restore();
  return image;
}

describe("gradient and pattern user-space anchors", () => {
  it("keeps shared gradient and pattern coordinates fixed to the card while dragging", () => {
    const host = pureimage.make(1, 1);
    const pattern = host.getContext("2d").createPattern(checkerTile(), "repeat");
    const gradient = host.getContext("2d").createLinearGradient(0, 0, 0, 120);
    gradient.addColorStop(0, "#ff0000");
    gradient.addColorStop(1, "#0000ff");

    const atOrigin = renderCardFill(pattern, 0, 0);
    const dragged = renderCardFill(pattern, 10, 20);

    // The device pixel at (baseX + cardX, baseY + cardY) samples card pixel (cardX, cardY).
    for (const [x, y, wanted] of [
      [0, 0, RED],
      [4, 0, BLUE],
      [0, 4, BLUE],
      [4, 4, RED],
    ] as const) {
      expect(atOrigin.getPixelRGBA(60 + x, 50 + y)).toBe(wanted);
      expect(dragged.getPixelRGBA(70 + x, 70 + y)).toBe(wanted);
    }

    const gradientAtOrigin = renderCardFill(gradient, 0, 0);
    const gradientDragged = renderCardFill(gradient, 10, 20);
    for (const [x, y] of [
      [10, 20],
      [40, 60],
      [70, 100],
    ]) {
      expect(gradientDragged.getPixelRGBA(70 + x, 70 + y)).toBe(
        gradientAtOrigin.getPixelRGBA(60 + x, 50 + y),
      );
    }
  });

  it("keeps the pattern phase anchored when the card is scaled", () => {
    const image = pureimage.make(240, 280);
    const ctx = image.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#202030";
    ctx.fillRect(0, 0, image.width, image.height);

    const pattern = ctx.createPattern(checkerTile(), "repeat");
    ctx.save();
    ctx.translate(40, 30);
    ctx.scale(2, 2);
    ctx.beginPath();
    ctx.rect(0, 0, 80, 120);
    ctx.clip();
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, 80, 120);
    ctx.restore();

    expect(image.getPixelRGBA(40, 30)).toBe(RED);
    expect(image.getPixelRGBA(48, 30)).toBe(BLUE);
    expect(image.getPixelRGBA(40, 38)).toBe(BLUE);
    expect(image.getPixelRGBA(48, 38)).toBe(RED);
  });

  it("drawImage copies a same-size one-pixel checker without swapping lines", () => {
    const source = pureimage.make(200, 200);
    for (let y = 0; y < 200; y++) {
      for (let x = 0; x < 200; x++) {
        source.setPixelRGBA(x, y, (x + y) % 2 === 0 ? RED : BLUE);
      }
    }

    const destination = pureimage.make(200, 200);
    destination.getContext("2d").drawImage(source, 0, 0, 200, 200);

    expect(Buffer.from(destination.data)).toEqual(Buffer.from(source.data));
  });

  it("anchors a gradient/pattern offscreen card through fractional drag and scale", () => {
    const card = pureimage.make(80, 120);
    const cardCtx = card.getContext("2d");
    cardCtx.imageSmoothingEnabled = false;
    cardCtx.fillStyle = cardCtx.createPattern(checkerTile(), "repeat");
    cardCtx.fillRect(0, 0, 80, 120);

    const main = pureimage.make(240, 260);
    const ctx = main.getContext("2d");
    ctx.fillStyle = "#202030";
    ctx.fillRect(0, 0, main.width, main.height);

    ctx.setTransform(1, 0, 0, 1, 70.3, 60.7);
    ctx.drawImage(card, 0, 0, 80, 120);
    expect(main.getPixelRGBA(70, 60)).toBe(BACKGROUND);
    expect(main.getPixelRGBA(71, 61)).toBe(RED);

    ctx.setTransform(2, 0, 0, 2, 40, 30);
    ctx.drawImage(card, 0, 0, 80, 120);
    expect(main.getPixelRGBA(47, 30)).toBe(RED);
    expect(main.getPixelRGBA(55, 30)).toBe(BLUE);

    const gradientCard = pureimage.make(80, 120);
    const gradientCtx = gradientCard.getContext("2d");
    const gradient = gradientCtx.createLinearGradient(0, 0, 0, 120);
    gradient.addColorStop(0, "#ff3366");
    gradient.addColorStop(1, "#3366ff");
    gradientCtx.fillStyle = gradient;
    gradientCtx.fillRect(0, 0, 80, 120);

    const gradientMain = pureimage.make(240, 260);
    const gradientMainCtx = gradientMain.getContext("2d");
    gradientMainCtx.fillStyle = "#202030";
    gradientMainCtx.fillRect(0, 0, 240, 260);
    gradientMainCtx.setTransform(2, 0, 0, 2, 40, 30);
    gradientMainCtx.drawImage(gradientCard, 0, 0, 80, 120);

    expect(gradientMain.getPixelRGBA(47, 30)).toBe(gradientCard.getPixelRGBA(3, 0));
    expect(gradientMain.getPixelRGBA(199, 30)).toBe(gradientCard.getPixelRGBA(79, 0));
  });

  it("keeps a clipped card continuous while preserving its transparent rounded corners", () => {
    const card = pureimage.make(80, 120);
    const cardCtx = card.getContext("2d");
    cardCtx.clearRect(0, 0, 80, 120);
    cardCtx.beginPath();
    cardCtx.roundRect(0, 0, 80, 120, 12);
    cardCtx.clip();
    cardCtx.fillStyle = cardCtx.createPattern(checkerTile(), "repeat");
    cardCtx.fillRect(0, 0, 80, 120);

    expect(Array.from(card.getPixelRGBA_separate(0, 0))).toEqual([0, 0, 0, 0]);
    expect(card.getPixelRGBA(20, 20)).toBe(RED);

    const main = pureimage.make(240, 260);
    const ctx = main.getContext("2d");
    ctx.fillStyle = "#202030";
    ctx.fillRect(0, 0, 240, 260);
    ctx.drawImage(card, 70, 60);

    expect(main.getPixelRGBA(70, 60)).toBe(BACKGROUND);
    expect(main.getPixelRGBA(90, 80)).toBe(card.getPixelRGBA(20, 20));
  });
});
