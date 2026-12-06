/**
 * Public, indexable pages of the site (without the locale prefix). Private areas (account,
 * workspace, admin, super-admin), sign-in flows and the offline page are never listed.
 */
export const PUBLIC_PAGES: readonly { path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" | "yearly" }[] = [
  { path: "", priority: 1, changeFrequency: "weekly" },
  { path: "/solutions", priority: 0.9, changeFrequency: "monthly" },
  { path: "/features", priority: 0.8, changeFrequency: "monthly" },
  { path: "/pricing", priority: 0.9, changeFrequency: "weekly" },
  { path: "/compare", priority: 0.6, changeFrequency: "monthly" },
  { path: "/downloads", priority: 0.8, changeFrequency: "weekly" },
  { path: "/documentation", priority: 0.7, changeFrequency: "monthly" },
  { path: "/support", priority: 0.6, changeFrequency: "monthly" },
  { path: "/help", priority: 0.8, changeFrequency: "weekly" },
  { path: "/help/articles", priority: 0.6, changeFrequency: "weekly" },
  { path: "/help/tutorials", priority: 0.5, changeFrequency: "weekly" },
  { path: "/help/faq", priority: 0.6, changeFrequency: "weekly" },
  { path: "/help/contact", priority: 0.6, changeFrequency: "monthly" },
  { path: "/security", priority: 0.4, changeFrequency: "yearly" },
  { path: "/changelog", priority: 0.5, changeFrequency: "weekly" },
  { path: "/trust", priority: 0.6, changeFrequency: "monthly" },
  { path: "/status", priority: 0.4, changeFrequency: "daily" },
  { path: "/legal", priority: 0.3, changeFrequency: "yearly" },
];

export const LOCALES = ["fr", "en"] as const;
export const DEFAULT_LOCALE = "fr";

/** Absolute URL of a page in one locale. */
export const localizedUrl = (siteUrl: string, locale: string, path: string): string => `${siteUrl.replace(/\/$/, "")}/${locale}${path}`;

/** hreflang alternates of a page: every locale plus x-default (the French page). */
export function languageAlternates(siteUrl: string, path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of LOCALES) out[l] = localizedUrl(siteUrl, l, path);
  out["x-default"] = localizedUrl(siteUrl, DEFAULT_LOCALE, path);
  return out;
}

/** Paths that must never be indexed or crawled. */
export const PRIVATE_PREFIXES = ["/api/", "/fr/account", "/en/account", "/fr/workspace", "/en/workspace", "/fr/admin", "/en/admin", "/fr/super-admin", "/en/super-admin", "/fr/offline", "/en/offline"];
