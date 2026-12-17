import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { Buffer } from "node:buffer";

export class SchoolSmtpEncryptionKeyError extends Error {}

function getEncryptionKey(): Buffer {
  const key = process.env.SCHOOL_SMTP_ENCRYPTION_KEY?.trim();
  if (!key || !/^[\da-f]{64}$/i.test(key)) {
    throw new SchoolSmtpEncryptionKeyError(
      "Set SCHOOL_SMTP_ENCRYPTION_KEY to a persistent 64-character hexadecimal key before configuring school SMTP.",
    );
  }
  return Buffer.from(key, "hex");
}

export function encryptSchoolSmtpPassword(password: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64")).join(".");
}

export function decryptSchoolSmtpPassword(encryptedPassword: string): string {
  const [encodedIv, encodedTag, encodedCiphertext, extra] = encryptedPassword.split(".");
  if (!encodedIv || !encodedTag || !encodedCiphertext || extra !== undefined) {
    throw new Error("Stored SMTP credentials have an invalid format.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(encodedIv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(encodedTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(encodedCiphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
