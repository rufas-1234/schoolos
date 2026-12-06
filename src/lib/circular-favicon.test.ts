import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { createCircularFavicon } from "./circular-favicon";

describe("createCircularFavicon", () => {
  it("crops the image to a circle with transparent corners", async () => {
    const source = await sharp({
      create: {
        width: 16,
        height: 16,
        channels: 4,
        background: { r: 243, g: 128, b: 32, alpha: 1 },
      },
    }).png().toBuffer();
    const favicon = await createCircularFavicon(source);
    const pixels = await sharp(favicon).ensureAlpha().raw().toBuffer();
    const alphaAt = (x: number, y: number) => pixels[(y * 128 + x) * 4 + 3];

    expect(alphaAt(0, 0)).toBe(0);
    expect(alphaAt(64, 64)).toBe(255);
  });
});
