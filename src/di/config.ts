/** Runtime configuration from environment variables (see .env.example). */
export const serverConfig = () => ({
  apiBaseUrl: process.env.API_BASE_URL ?? "http://localhost:8000",
  secureCookies: process.env.SESSION_COOKIE_SECURE === "true",
});

export const publicConfig = {
  desktopDownloadUrl: process.env.NEXT_PUBLIC_DESKTOP_DOWNLOAD_URL || null,
  desktopUrlScheme: process.env.NEXT_PUBLIC_DESKTOP_URL_SCHEME || null,
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  /** Fallback VAPID public key, used only when the API enables Web Push without publishing its key. */
  vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null,
};
