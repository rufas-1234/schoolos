import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decryptSchoolSmtpPassword,
  encryptSchoolSmtpPassword,
  SchoolSmtpEncryptionKeyError,
} from "./school-smtp-credentials";

describe("school SMTP credential encryption", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("encrypts passwords and decrypts them only with the configured key", () => {
    vi.stubEnv("SCHOOL_SMTP_ENCRYPTION_KEY", "a".repeat(64));
    const password = "mail secret with spaces";
    const encrypted = encryptSchoolSmtpPassword(password);

    expect(encrypted).not.toContain(password);
    expect(decryptSchoolSmtpPassword(encrypted)).toBe(password);

    vi.stubEnv("SCHOOL_SMTP_ENCRYPTION_KEY", "b".repeat(64));
    expect(() => decryptSchoolSmtpPassword(encrypted)).toThrow();
  });

  it("requires a persistent 32-byte encryption key", () => {
    vi.stubEnv("SCHOOL_SMTP_ENCRYPTION_KEY", "");

    expect(() => encryptSchoolSmtpPassword("secret")).toThrow(SchoolSmtpEncryptionKeyError);
  });
});
