import { publicMetadata } from "@/presentation/seo/metadata";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { WORKSPACE_MODULES } from "@/domain/workspace/modules";

/** Module-level desktop / web distribution (WE §7 table). Feature-level truth is the API catalog. */
const DISTRIBUTION: Record<string, "limited" | "extensive" | "light"> = {
  M2: "limited", M3: "limited", M4: "limited", M5: "extensive", M6: "limited", M7: "extensive",
  M9: "limited", M10: "light", M11: "extensive", M12: "limited", M13: "limited", M14: "extensive",
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/features", "features");
}

export default async function FeaturesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("features");
  const tm = await getTranslations("modules");
  return (
    <div className="ce-container ce-section ce-stack">
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      <div className="ce-table-wrap">
        <table className="ce-table">
          <caption>{t("caption")}</caption>
          <thead>
            <tr><th scope="col">{t("module")}</th><th scope="col">{t("desktop")}</th><th scope="col">{t("web")}</th></tr>
          </thead>
          <tbody>
            <tr><th scope="row">{tm("M1")}</th><td>{t("levels.full")}</td><td>{t("levels.full")}</td></tr>
            {WORKSPACE_MODULES.map((m) => (
              <tr key={m.code}>
                <th scope="row">{tm(m.code)}</th>
                <td>{t("levels.full")}</td>
                <td>{t(`levels.${DISTRIBUTION[m.code] ?? "limited"}`)}</td>
              </tr>
            ))}
            <tr><th scope="row">{tm("M8")}</th><td>{t("levels.none")}</td><td>{t("levels.full")}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="ce-small ce-muted">{t("note")}</p>
    </div>
  );
}
