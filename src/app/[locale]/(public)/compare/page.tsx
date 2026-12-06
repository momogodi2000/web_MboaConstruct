import { getTranslations, setRequestLocale } from "next-intl/server";
import { RoiWorksheet } from "@/presentation/public/roi-worksheet";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/compare", "compare");
}

const ROWS = ["source", "access", "offline", "approvals", "audit", "payments", "reporting"] as const;

/**
 * Factual comparison of working methods (no competitor names, no customer statistics, no
 * testimonials) and an ROI worksheet that only restates the visitor's own figures.
 */
export default async function ComparePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("compare");
  return (
    <div className="ce-container ce-section ce-stack">
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      <div className="ce-table-wrap">
        <table className="ce-table">
          <caption>{t("caption")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("topic")}</th>
              <th scope="col">{t("usual")}</th>
              <th scope="col">ConstructEase Pro</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r}>
                <th scope="row">{t(`rows.${r}.topic`)}</th>
                <td>{t(`rows.${r}.usual`)}</td>
                <td>{t(`rows.${r}.ce`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="ce-stack" aria-labelledby="roi-title">
        <h2 id="roi-title">{t("roiTitle")}</h2>
        <p className="ce-muted">{t("roiIntro")}</p>
        <RoiWorksheet />
      </section>
    </div>
  );
}
