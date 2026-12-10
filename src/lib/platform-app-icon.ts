import sharp from "sharp";

export async function createSchoolOSAppIcon(
  image: Buffer,
  size: number,
  purpose: "any" | "maskable",
) {
  const contentSize = Math.round(size * (purpose === "maskable" ? 0.72 : 0.9));
  const left = Math.floor((size - contentSize) / 2);
  const top = Math.floor((size - contentSize) / 2);
  const circularMask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${contentSize}" height="${contentSize}"><circle cx="${contentSize / 2}" cy="${contentSize / 2}" r="${contentSize / 2}" fill="white"/></svg>`,
  );
  const content = sharp(image)
    .resize(contentSize, contentSize, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .composite([{ input: circularMask, blend: "dest-in" }])
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: await content, left, top }])
    .png()
    .toBuffer();
}
