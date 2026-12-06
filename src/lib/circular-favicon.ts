import sharp from "sharp";

const faviconSize = 128;
const circularMask = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${faviconSize}" height="${faviconSize}"><circle cx="${faviconSize / 2}" cy="${faviconSize / 2}" r="${faviconSize / 2}" fill="white"/></svg>`,
);

export function createCircularFavicon(image: Buffer) {
  return sharp(image)
    .resize(faviconSize, faviconSize, { fit: "cover" })
    .composite([{ input: circularMask, blend: "dest-in" }])
    .png()
    .toBuffer();
}
