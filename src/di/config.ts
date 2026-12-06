/**
 * Session cookies are Secure (and `__Host-` prefixed) everywhere except in development, unless
 * SESSION_COOKIE_SECURE says otherwise explicitly (the e2e suite serves the build over plain HTTP).
 */
export function secureCookiesFrom(env: Record<string, string | undefined>): boolean {
  const explicit = env.SESSION_COOKIE_SECURE?.trim().toLowerCase();
  if (explicit === "true") return true;
  if (explicit === "false") return false;
  return env.NODE_ENV !== "development";
}

/** Runtime configuration from environment variables (see .env.example). */
export const serverConfig = () => ({
  apiBaseUrl: process.env.API_BASE_URL ?? "http://localhost:8000",
  secureCookies: secureCookiesFrom(process.env),
});

/**
 * GA4 measurement ID, read at run time on the server (not inlined at build time) so one build
 * serves every environment. Blank or malformed = analytics disabled entirely.
 */
export function analyticsId(env: Record<string, string | undefined> = process.env): string | null {
  const key = "NEXT_PUBLIC_GA_MEASUREMENT_ID";
  const id = env[key]?.trim() ?? "";
  return /^G-[A-Z0-9]{4,16}$/.test(id) ? id : null;
}

export const publicConfig = {
  appVersion: process.env.NEXT_PUBLIC_APP_VERSION || "",
  desktopDownloadUrl: process.env.NEXT_PUBLIC_DESKTOP_DOWNLOAD_URL || null,
  desktopUrlScheme: process.env.NEXT_PUBLIC_DESKTOP_URL_SCHEME || null,
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  /** Fallback VAPID public key, used only when the API enables Web Push without publishing its key. */
  vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null,
};
