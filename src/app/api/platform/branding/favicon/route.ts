import { createCircularFavicon } from "@/lib/circular-favicon";
import { getSchoolOSBrandingImage } from "@/lib/platform-logo-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const favicon = await createCircularFavicon(await getSchoolOSBrandingImage());

  return new Response(favicon, {
    headers: {
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "Content-Type": "image/png",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
