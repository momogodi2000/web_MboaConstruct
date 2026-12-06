import "@/presentation/design-system/global.css";
import { type Metadata, type Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { type ReactNode } from "react";
import { publicConfig } from "@/di/config";
import { fontVariables } from "@/presentation/design-system/fonts";
import { PUBLIC_CLIENT_NAMESPACES, pickMessages } from "@/presentation/i18n/client-messages";
import { routing } from "@/presentation/i18n/routing";
import { AppProviders } from "@/presentation/providers/app-providers";
import { THEME_COLOR } from "@/presentation/pwa/manifest";
import { ServiceWorkerRegistrar } from "@/presentation/pwa/sw-registrar";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const viewport: Viewport = {
  themeColor: THEME_COLOR,
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return {
    metadataBase: new URL(publicConfig.siteUrl),
    title: { default: t("title"), template: `%s · ConstructEase Pro` },
    description: t("description"),
    applicationName: "ConstructEase Pro",
    manifest: `/${locale}/manifest.webmanifest`,
    icons: {
      icon: [
        { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
        { url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
    appleWebApp: { capable: true, title: "ConstructEase", statusBarStyle: "default" },
    formatDetection: { telephone: false },
    openGraph: { title: t("title"), description: t("description"), siteName: "ConstructEase Pro", locale: locale === "en" ? "en_GB" : "fr_CM" },
  };
}

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const messages = await getMessages();
  return (
    <html lang={locale} data-theme="light" className={fontVariables}>
      <body>
        <NextIntlClientProvider locale={locale} messages={pickMessages(messages, PUBLIC_CLIENT_NAMESPACES)}>
          <AppProviders>{children}</AppProviders>
          <ServiceWorkerRegistrar />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
