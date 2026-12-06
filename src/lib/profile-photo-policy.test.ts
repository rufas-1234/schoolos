import { describe, expect, it } from "vitest";
import { isOwnedUserProfilePhotoKey } from "./profile-photo-policy";

describe("isOwnedUserProfilePhotoKey", () => {
  it("accepts photo keys scoped to the signed-in user", () => {
    expect(isOwnedUserProfilePhotoKey("user-1", "user-1/photo.webp")).toBe(true);
  });

  it("rejects other users' keys and keys without an object name", () => {
    expect(isOwnedUserProfilePhotoKey("user-1", "user-2/photo.webp")).toBe(false);
    expect(isOwnedUserProfilePhotoKey("user-1", "user-1/")).toBe(false);
    expect(isOwnedUserProfilePhotoKey("user-1", null)).toBe(false);
  });
});
