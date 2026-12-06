import { describe, expect, it, vi } from "vitest";
import { readSchoolOSLogoImage } from "./platform-logo-image";

describe("readSchoolOSLogoImage", () => {
  it("fetches a redirected storage image before returning its bytes", async () => {
    const bytes = Buffer.from("logo-image");
    const fetch = vi.fn().mockResolvedValue(new Response(bytes));
    vi.stubGlobal("fetch", fetch);
    try {
      const image = await readSchoolOSLogoImage(
        Response.redirect("https://storage.example/logo.png", 302),
      );

      expect(image).toEqual(bytes);
      expect(fetch).toHaveBeenCalledWith(
        "https://storage.example/logo.png",
        { cache: "no-store" },
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("returns null only when no logo is configured", async () => {
    await expect(readSchoolOSLogoImage(new Response(null, { status: 404 }))).resolves.toBeNull();
  });
});
