import { getTranslations } from "next-intl/server";
import { Link } from "@/presentation/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <main id="main" className="ce-container ce-section ce-stack" style={{ maxWidth: 640 }}>
      <h1>{t("title")}</h1>
      <p>{t("body")}</p>
      <p>
        <Link className="ce-button" href="/">{t("home")}</Link>
      </p>
    </main>
  );
}
