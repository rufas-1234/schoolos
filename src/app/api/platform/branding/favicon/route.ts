import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createCircularFavicon } from "@/lib/circular-favicon";
import { getSchoolOSLogoResponse } from "@/lib/platform-logo-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const logo = await getSchoolOSLogoResponse();
  if (!logo.ok && logo.status !== 404) {
    const headers = new Headers(logo.headers);
    headers.set("Cache-Control", "no-store");
    return new Response(logo.body, { status: logo.status, headers });
  }

  const image = logo.ok
    ? Buffer.from(await logo.arrayBuffer())
    : await readFile(join(process.cwd(), "public", "schoolos-favicon.svg"));
  const favicon = await createCircularFavicon(image);

  return new Response(favicon, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "image/png",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
