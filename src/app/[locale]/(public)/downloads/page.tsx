import { publicMetadata } from "@/presentation/seo/metadata";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicContainer } from "@/di/server";
import { formatDate } from "@/presentation/format";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/downloads", "downloads");
}

export default async function DownloadsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("downloads");
  const c = publicContainer(locale);
  const releases = await c.catalog.latestReleases();
  return (
    <div className="ce-container ce-section ce-stack">
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      <div className="ce-grid ce-grid--wide">
        {releases.map((r) => (
          <section key={r.platform} className="ce-card" aria-labelledby={`dl-${r.platform}`}>
            <h2 id={`dl-${r.platform}`}>{t(`platforms.${r.platform}`)}</h2>
            {r.version && r.downloadUrl ? (
              <>
                <p>{t("version", { version: r.version })} · {formatDate(r.publishedAt, locale)}</p>
                <p className="ce-small">{t("sha256")} <code style={{ wordBreak: "break-all" }}>{r.sha256}</code></p>
                {(locale === "en" ? r.notesEn : r.notesFr) && <p className="ce-small">{locale === "en" ? r.notesEn : r.notesFr}</p>}
                <a className="ce-button" href={r.downloadUrl}>{t("download")}</a>
              </>
            ) : (
              <p className="ce-muted">{t("none")}</p>
            )}
            <p className="ce-small ce-muted" style={{ marginTop: 12 }}>{t(`requirements.${r.platform}`)}</p>
          </section>
        ))}
      </div>
      <p className="ce-small ce-muted">{t("licenseNote")}</p>
    </div>
  );
}
