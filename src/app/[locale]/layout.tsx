import "@fontsource-variable/montserrat";
import "@fontsource-variable/inter";
import "@/presentation/design-system/global.css";
import { type Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { type ReactNode } from "react";
import { publicConfig } from "@/di/config";
import { routing } from "@/presentation/i18n/routing";
import { AppProviders } from "@/presentation/providers/app-providers";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return {
    metadataBase: new URL(publicConfig.siteUrl),
    title: { default: t("title"), template: `%s · ConstructEase Pro` },
    description: t("description"),
    icons: { icon: "/logo.png" },
    alternates: { languages: { fr: "/fr", en: "/en" } },
    openGraph: { title: t("title"), description: t("description"), siteName: "ConstructEase Pro", locale: locale === "en" ? "en_GB" : "fr_CM" },
  };
}

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const messages = await getMessages();
  return (
    <html lang={locale} data-theme="light">
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <AppProviders>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
