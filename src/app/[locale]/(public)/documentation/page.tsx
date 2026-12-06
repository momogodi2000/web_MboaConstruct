import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/presentation/i18n/navigation";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/documentation", "documentation");
}

const SECTIONS = [
  { id: "start", links: [["/register", "register"], ["/login", "login"]] },
  { id: "desktop", links: [["/downloads", "downloads"]] },
  { id: "web", links: [["/workspace", "workspace"], ["/account", "account"]] },
  { id: "access", links: [["/pricing", "pricing"], ["/features", "features"]] },
  { id: "security", links: [["/account/security", "security"], ["/trust", "trust"]] },
  { id: "data", links: [["/account/privacy", "privacy"], ["/legal", "legal"]] },
] as const;

/** Product documentation hub: how the platform works, with links to the real screens. */
export default async function DocumentationPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("documentation");
  return (
    <div className="ce-container ce-section ce-stack">
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      <nav aria-label={t("toc")} className="ce-card ce-card--plain">
        <ol>
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a href={`#doc-${s.id}`}>{t(`sections.${s.id}.title`)}</a>
            </li>
          ))}
        </ol>
      </nav>
      {SECTIONS.map((s) => (
        <section key={s.id} id={`doc-${s.id}`} className="ce-stack" aria-labelledby={`doc-${s.id}-title`}>
          <h2 id={`doc-${s.id}-title`}>{t(`sections.${s.id}.title`)}</h2>
          <ol className="ce-stack" style={{ paddingInlineStart: 20 }}>
            {(["1", "2", "3"] as const).map((n) => (
              <li key={n}>{t(`sections.${s.id}.steps.${n}`)}</li>
            ))}
          </ol>
          <p className="ce-row">
            {s.links.map(([href, key]) => (
              <Link key={href} href={href} className="ce-button ce-button--secondary ce-button--small">
                {t(`links.${key}`)}
              </Link>
            ))}
          </p>
        </section>
      ))}
    </div>
  );
}
