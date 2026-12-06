import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createCircularFavicon } from "@/lib/circular-favicon";
import { readSchoolOSLogoImage } from "@/lib/platform-logo-image";
import { getSchoolOSLogoResponse } from "@/lib/platform-logo-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const image = await readSchoolOSLogoImage(await getSchoolOSLogoResponse())
    ?? await readFile(join(process.cwd(), "public", "schoolos-favicon.svg"));
  const favicon = await createCircularFavicon(image);

  return new Response(favicon, {
    headers: {
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "Content-Type": "image/png",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
