export function shouldRefreshSupabaseSession(pathname: string, method: string) {
  if (pathname === "/login") return false;
  return !(pathname === "/api/auth/identifier/sign-in" && method === "POST");
}
