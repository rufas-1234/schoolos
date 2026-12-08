import { afterEach, describe, expect, it, vi } from "vitest";
import { getAuthRedirectUrl } from "./auth-redirect";

describe("getAuthRedirectUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses the configured canonical origin instead of the request alias", () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://www.kamlytics.com");

    expect(getAuthRedirectUrl(
      "/auth/callback?type=recovery",
      "https://schoolos-sooty.vercel.app",
    )).toBe("https://www.kamlytics.com/auth/callback?type=recovery");
  });

  it("falls back to the request origin when no canonical origin is configured", () => {
    vi.stubEnv("BETTER_AUTH_URL", " ");

    expect(getAuthRedirectUrl(
      "/auth/callback?type=recovery",
      "http://localhost:3000",
    )).toBe("http://localhost:3000/auth/callback?type=recovery");
  });

  it("can target the reset page directly so recovery tokens reach the browser client", () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://www.kamlytics.com");

    expect(getAuthRedirectUrl(
      "/reset-password",
      "https://schoolos-sooty.vercel.app",
    )).toBe("https://www.kamlytics.com/reset-password");
  });
});
