import { describe, expect, it } from "vitest";
import { hasImageCacheKey, setPrivateImageCacheHeaders, studentPhotoSource, withImageCacheKey } from "./image-cache";

describe("image cache helpers", () => {
  it("adds a cache-busting key without replacing existing query parameters", () => {
    expect(withImageCacheKey("/image?size=small", "school/photo 1.png"))
      .toBe("/image?size=small&v=school%2Fphoto%201.png");
  });

  it("builds versioned student photo URLs for each audience", () => {
    expect(studentPhotoSource("student-id", "school/photo.png"))
      .toBe("/api/admin/students/student-id/photo?v=school%2Fphoto.png");
    expect(studentPhotoSource("student-id", "school/photo.png", "portal"))
      .toBe("/api/portal/student/student-id/photo?v=school%2Fphoto.png");
  });

  it("sets a private immutable cache and varies it by session cookie", () => {
    const headers = new Headers();

    setPrivateImageCacheHeaders(headers);

    expect(headers.get("Cache-Control")).toBe("private, max-age=31536000, immutable");
    expect(headers.get("Vary")).toBe("Cookie");
    expect(hasImageCacheKey(new Request("https://schoolos.test/photo?v=key"), "key")).toBe(true);
    expect(hasImageCacheKey(new Request("https://schoolos.test/photo?v=other"), "key")).toBe(false);
  });
});
