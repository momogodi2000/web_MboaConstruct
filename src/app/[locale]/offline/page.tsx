import { type Metadata } from "next";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PRIVATE_METADATA } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "offline" });
  return { ...PRIVATE_METADATA, title: t("metaTitle") };
}

/**
 * Offline fallback, precached by the service worker. It is self-contained (no API call, no
 * client script needed) and served when a page cannot be reached.
 */
export default async function OfflinePage({ params }: { params: Promise<{ locale: string }> }) {
  await connection();
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("offline");
  return (
    <main id="main" className="ce-container ce-section ce-stack" style={{ maxWidth: 640 }}>
      <h1>{t("title")}</h1>
      <p>{t("body")}</p>
      <p className="ce-muted">{t("privacy")}</p>
      <p>
        <a className="ce-button" href={`/${locale}`}>
          {t("retry")}
        </a>
      </p>
      <p className="ce-small ce-muted">{t("desktop")}</p>
    </main>
  );
}
