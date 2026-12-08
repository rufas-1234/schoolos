import { describe, expect, it } from "vitest";
import { hasRecoveryAuthenticationMethod, isRecoveryCallbackWithoutCode } from "./recovery-session";

describe("recovery session helpers", () => {
  it("recognizes recovery authentication claims", () => {
    expect(hasRecoveryAuthenticationMethod([{ method: "recovery" }])).toBe(true);
    expect(hasRecoveryAuthenticationMethod([{ method: "otp" }])).toBe(true);
    expect(hasRecoveryAuthenticationMethod([{ method: "password" }])).toBe(false);
    expect(hasRecoveryAuthenticationMethod(null)).toBe(false);
  });

  it("only sends code-less recovery callbacks to the reset page", () => {
    expect(isRecoveryCallbackWithoutCode(null, "recovery")).toBe(true);
    expect(isRecoveryCallbackWithoutCode("auth-code", "recovery")).toBe(false);
    expect(isRecoveryCallbackWithoutCode(null, "email-confirmation")).toBe(false);
  });
});
