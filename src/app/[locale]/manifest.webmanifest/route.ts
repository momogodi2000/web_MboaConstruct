import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { webManifest } from "@/presentation/pwa/manifest";
import { routing } from "@/presentation/i18n/routing";

export const dynamic = "force-static";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/** Web app manifest per locale (name, description and start URL in the user's language). */
export async function GET(_req: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const lang = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  const t = await getTranslations({ locale: lang, namespace: "pwa" });
  return new Response(JSON.stringify(webManifest(lang, { description: t("description"), shortcutWorkspace: t("shortcutWorkspace"), shortcutHelp: t("shortcutPricing") })), {
    headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
}
