export function shouldRefreshSupabaseSession(pathname: string, method: string) {
  if (pathname === "/login") return false;
  return !(
    method === "POST" &&
    (pathname === "/api/auth/identifier/sign-in"
      || pathname === "/api/auth/google/start"
      || pathname === "/api/auth/google/signup/start")
  );
}
