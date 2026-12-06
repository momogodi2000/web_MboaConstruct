import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicContainer } from "@/di/server";
import { formatDate } from "@/presentation/format";
import { Link } from "@/presentation/i18n/navigation";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/changelog", "changelog");
}

/** Release notes as published by the release pipeline (latest signed desktop release per platform). */
export default async function ChangelogPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("changelog");
  const c = publicContainer(locale);
  const [legal, releases] = await Promise.all([c.catalog.legalIdentity().catch(() => null), c.catalog.latestReleases()]);
  return (
    <div className="ce-container ce-section ce-stack">
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      {legal && (
        <section className="ce-card" aria-labelledby="cl-platform">
          <h2 id="cl-platform">{t("platform")}</h2>
          <p>{t("platformVersion", { version: legal.productVersion })}</p>
        </section>
      )}
      {releases.map((r) => (
        <section key={r.platform} className="ce-card" aria-labelledby={`cl-${r.platform}`}>
          <h2 id={`cl-${r.platform}`}>{t(`desktop.${r.platform}`)}</h2>
          {r.version ? (
            <>
              <p>
                {t("version", { version: r.version })}
                {r.publishedAt && <> · <time dateTime={r.publishedAt}>{formatDate(r.publishedAt, locale)}</time></>}
              </p>
              <p style={{ whiteSpace: "pre-line" }}>{(locale === "en" ? r.notesEn : r.notesFr) || t("noNotes")}</p>
            </>
          ) : (
            <p className="ce-muted">{t("none")}</p>
          )}
        </section>
      ))}
      <p>
        <Link href="/downloads">{t("downloads")}</Link>
      </p>
    </div>
  );
}
