/** Only same-site relative paths are accepted as a post-login destination (no open redirect). */
export function safeNext(next: string | null | undefined, fallback = "/workspace"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next.replace(/^\/(fr|en)(?=\/|$)/, "") || fallback;
}
