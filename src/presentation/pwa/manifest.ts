/** Brand colours of the installed app (design tokens: primary #05488c, deep navy #052651). */
export const THEME_COLOR = "#05488c";
export const BACKGROUND_COLOR = "#052651";

export interface ManifestText {
  readonly description: string;
  readonly shortcutWorkspace: string;
  readonly shortcutHelp: string;
}

/**
 * Installable app shell. Offline use is limited to the shell and an offline page: the web
 * stays online-first and private data is never cached (Web Expansion spec, Sprint 18).
 */
export function webManifest(locale: string, text: ManifestText) {
  return {
    id: `/${locale}`,
    name: "ConstructEase Pro",
    short_name: "ConstructEase",
    description: text.description,
    lang: locale,
    dir: "ltr",
    start_url: `/${locale}`,
    scope: "/",
    display: "standalone",
    orientation: "any",
    theme_color: THEME_COLOR,
    background_color: BACKGROUND_COLOR,
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: text.shortcutWorkspace, url: `/${locale}/workspace`, icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: text.shortcutHelp, url: `/${locale}/pricing`, icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
