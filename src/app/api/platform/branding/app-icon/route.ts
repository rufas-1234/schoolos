import { createSchoolOSAppIcon } from "@/lib/platform-app-icon";
import { getSchoolOSBrandingImage } from "@/lib/platform-logo-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const supportedSizes = new Set([180, 192, 512]);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const size = Number(searchParams.get("size"));
  const purpose = searchParams.get("purpose") ?? "any";

  if (!supportedSizes.has(size) || (purpose !== "any" && purpose !== "maskable")) {
    return Response.json({ error: "Choose a supported app icon size and purpose." }, { status: 400 });
  }

  const icon = await createSchoolOSAppIcon(
    await getSchoolOSBrandingImage(),
    size,
    purpose,
  );

  return new Response(icon, {
    headers: {
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "Content-Type": "image/png",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
