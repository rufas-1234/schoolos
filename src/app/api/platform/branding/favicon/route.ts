import { createSchoolOSAppIcon } from "@/lib/platform-app-icon";
import { getSchoolOSBrandingImage } from "@/lib/platform-logo-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const favicon = await createSchoolOSAppIcon(await getSchoolOSBrandingImage(), 128, "any");

  return new Response(favicon, {
    headers: {
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "Content-Type": "image/png",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
