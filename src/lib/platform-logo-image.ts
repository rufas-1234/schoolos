import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getSchoolOSLogoResponse } from "./platform-logo-response";

export async function readSchoolOSLogoImage(response: Response) {
  if (response.status === 404) return null;

  let imageResponse = response;
  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get("location");
    if (!location) throw new Error("Kamlytics SchoolOS logo storage returned a redirect without a location.");
    imageResponse = await fetch(location, { cache: "no-store" });
  }
  if (!imageResponse.ok) {
    throw new Error(`Kamlytics SchoolOS logo storage returned status ${imageResponse.status}.`);
  }

  return Buffer.from(await imageResponse.arrayBuffer());
}

export async function getSchoolOSBrandingImage() {
  return await readSchoolOSLogoImage(await getSchoolOSLogoResponse())
    ?? await readFile(join(process.cwd(), "public", "schoolos-favicon.svg"));
}
