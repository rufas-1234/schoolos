import { describe, expect, it } from "vitest";
import { shouldRefreshSupabaseSession } from "./session-refresh-policy";

describe("shouldRefreshSupabaseSession", () => {
  it("skips the session lookup on the login page and password sign-in request", () => {
    expect(shouldRefreshSupabaseSession("/login", "GET")).toBe(false);
    expect(shouldRefreshSupabaseSession("/login", "POST")).toBe(false);
    expect(shouldRefreshSupabaseSession("/api/auth/identifier/sign-in", "POST")).toBe(false);
  });

  it("continues refreshing sessions on protected pages and other requests", () => {
    expect(shouldRefreshSupabaseSession("/admin", "GET")).toBe(true);
    expect(shouldRefreshSupabaseSession("/api/auth/identifier/sign-in", "GET")).toBe(true);
  });
});
