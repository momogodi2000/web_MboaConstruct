import { type Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { publicConfig } from "@/di/config";
import { languageAlternates, localizedUrl } from "@/domain/site/routes";

/**
 * Metadata of a public page: title, description, canonical URL, fr/en/x-default alternates,
 * Open Graph and Twitter card with the generated social image of the locale.
 */
export async function publicMetadata(locale: string, path: string, namespace: string, opts: { titleKey?: string; descriptionKey?: string; values?: Record<string, string> } = {}): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace });
  const title = t(opts.titleKey ?? "metaTitle", opts.values);
  const description = t(opts.descriptionKey ?? "metaDescription", opts.values);
  return pageMetadata(locale, path, title, description);
}

export function pageMetadata(locale: string, path: string, title: string, description: string): Metadata {
  const site = publicConfig.siteUrl;
  const url = localizedUrl(site, locale, path);
  const image = { url: `/${locale}/opengraph-image`, width: 1200, height: 630, alt: "ConstructEase Pro" };
  return {
    title,
    description,
    alternates: { canonical: url, languages: languageAlternates(site, path) },
    openGraph: {
      type: "website",
      url,
      title,
      description,
      siteName: "ConstructEase Pro",
      locale: locale === "en" ? "en_GB" : "fr_CM",
      alternateLocale: locale === "en" ? ["fr_CM"] : ["en_GB"],
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
    robots: { index: true, follow: true },
  };
}

/** Private areas: never indexed, never followed. */
export const PRIVATE_METADATA: Metadata = {
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};
