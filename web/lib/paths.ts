// Pure helpers about addresses inside the app. No server-only imports, so they can be unit tested.

const PUBLIC_PREFIXES = ["/sign-in", "/sign-up", "/forgot-password", "/auth/"];

/** Pages a signed-out visitor may open. */
export function isPublicPath(path: string): boolean {
  return PUBLIC_PREFIXES.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p || path.startsWith(p + "/")));
}

/**
 * Where to go after signing in. Only a path inside this app is allowed, so a
 * link like ?next=https://evil.example can't send someone to another site.
 */
export function safeNext(next: unknown, fallback = "/home"): string {
  if (typeof next !== "string" || next.length > 500) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  try {
    const u = new URL(next, "https://app.invalid");
    if (u.origin !== "https://app.invalid") return fallback;
    return u.pathname + u.search;
  } catch {
    return fallback;
  }
}
