import { type MetadataRoute } from "next";
import { publicConfig } from "@/di/config";
import { WORKSPACE_MODULES } from "@/domain/workspace/modules";
import { languageAlternates, LOCALES, localizedUrl, PUBLIC_PAGES } from "@/domain/site/routes";

/** Every public page in fr and en, each with its hreflang alternates (x-default = fr). */
export default function sitemap(): MetadataRoute.Sitemap {
  const site = publicConfig.siteUrl;
  const pages = [
    ...PUBLIC_PAGES,
    ...WORKSPACE_MODULES.map((m) => ({ path: `/solutions/${m.slug}`, priority: 0.7, changeFrequency: "monthly" as const })),
  ];
  return pages.flatMap((p) =>
    LOCALES.map((locale) => ({
      url: localizedUrl(site, locale, p.path),
      changeFrequency: p.changeFrequency,
      priority: p.priority,
      alternates: { languages: languageAlternates(site, p.path) },
    })),
  );
}
