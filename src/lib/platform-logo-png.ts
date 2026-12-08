import sharp from "sharp";
import { getSchoolOSLogoResponse } from "./platform-logo-response";
import { readSchoolOSLogoImage } from "./platform-logo-image";

export async function getSchoolOSLogoPng() {
  const image = await readSchoolOSLogoImage(await getSchoolOSLogoResponse());
  return image ? sharp(image).png().toBuffer() : undefined;
}
