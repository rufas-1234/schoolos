import sharp from "sharp";

const logoNavy = { r: 8, g: 47, b: 87 };

async function recolorOrangeAccents(image: Buffer) {
  const { data, info } = await sharp(image)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let index = 0; index < data.length; index += info.channels) {
    const red = data[index];
    const green = data[index + 1];
    const blue = data[index + 2];
    const maximum = Math.max(red, green, blue);
    const minimum = Math.min(red, green, blue);
    const delta = maximum - minimum;
    if (maximum === 0 || delta === 0) continue;

    let hue = maximum === red
      ? 60 * (((green - blue) / delta) % 6)
      : maximum === green
        ? 60 * ((blue - red) / delta + 2)
        : 60 * ((red - green) / delta + 4);
    if (hue < 0) hue += 360;

    const saturation = delta / maximum;
    if (hue >= 12 && hue <= 62 && saturation > 0.16) {
      data[index] = logoNavy.r;
      data[index + 1] = logoNavy.g;
      data[index + 2] = logoNavy.b;
    }
  }

  return sharp(data, {
    raw: {
      width: info.width,
      height: info.height,
      channels: info.channels,
    },
  }).png().toBuffer();
}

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
  const resizedContent = await sharp(image)
    .resize(contentSize, contentSize, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
  const recoloredContent = await recolorOrangeAccents(resizedContent);
  const content = await sharp(recoloredContent)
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
    .composite([{ input: content, left, top }])
    .png()
    .toBuffer();
}
