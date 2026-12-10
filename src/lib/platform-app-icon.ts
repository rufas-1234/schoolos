import sharp from "sharp";

const backgroundColor = "#F38020";

export async function createSchoolOSAppIcon(
  image: Buffer,
  size: number,
  purpose: "any" | "maskable",
) {
  const contentSize = Math.round(size * (purpose === "maskable" ? 0.54 : 0.88));
  const left = Math.floor((size - contentSize) / 2);
  const top = Math.floor((size - contentSize) / 2);
  const content = sharp(image)
    .resize(contentSize, contentSize, { fit: "contain" })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: backgroundColor,
    },
  })
    .composite([{ input: await content, left, top }])
    .png()
    .toBuffer();
}
