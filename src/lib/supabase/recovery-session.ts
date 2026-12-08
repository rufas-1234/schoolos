export function hasRecoveryAuthenticationMethod(methods: unknown): boolean {
  return Array.isArray(methods) && methods.some(
    (entry) => typeof entry === "object"
      && entry !== null
      && "method" in entry
      && (entry.method === "recovery" || entry.method === "otp"),
  );
}

export function isRecoveryCallbackWithoutCode(code: string | null, type: string | null): boolean {
  return !code && type === "recovery";
}
