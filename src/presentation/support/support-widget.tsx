"use client";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { contextHelp } from "@/domain/support/context-help";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { Link, usePathname } from "@/presentation/i18n/navigation";

/**
 * "Help & Support" widget on every authenticated screen (support_services.md §11). It only
 * passes the current screen as context when the user opens a request; nothing about the
 * project is sent automatically. Availability is the API's answer, never assumed.
 */
export function SupportWidget() {
  const t = useTranslations("support.widget");
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const panel = useId();
  const from = { from: pathname };
  const help = contextHelp(pathname);
  return (
    <div className="ce-support-widget">
      {open && (
        <section id={panel} className="ce-support-widget__panel ce-card" aria-label={t("title")}>
          <div className="ce-row ce-row--between">
            <h2 style={{ fontSize: "1.05rem", margin: 0 }}>{t("title")}</h2>
            <button type="button" className="ce-link-button" onClick={() => setOpen(false)}>
              {t("close")}
            </button>
          </div>
          <Availability />
          <ul className="ce-support-widget__links">
            {help && (
              <li>
                <Link href={{ pathname: "/help/articles", query: help.category ? { category: help.category } : { search: help.search ?? "" } }}>{t("contextHelp", { topic: t(`topics.${help.topic}`) })}</Link>
              </li>
            )}
            <li>
              <Link href="/help">{t("search")}</Link>
            </li>
            <li>
              <Link href="/account/support/conversations">{t("chat")}</Link>
            </li>
            <li>
              <Link href={{ pathname: "/account/support/new", query: from }}>{t("ticket")}</Link>
            </li>
            <li>
              <Link href={{ pathname: "/account/support/new", query: { ...from, type: "bug" } }}>{t("bug")}</Link>
            </li>
            <li>
              <Link href="/account/support/feedback">{t("idea")}</Link>
            </li>
            <li>
              <Link href="/account/support">{t("requests")}</Link>
            </li>
            <li>
              <Link href="/help/tutorials">{t("tutorials")}</Link>
            </li>
            <li>
              <Link href="/status">{t("status")}</Link>
            </li>
          </ul>
          <p className="ce-small ce-muted" style={{ margin: 0 }}>
            {t("noSecrets")}
          </p>
        </section>
      )}
      <button type="button" className="ce-button ce-support-widget__toggle" aria-expanded={open} aria-controls={open ? panel : undefined} onClick={() => setOpen((v) => !v)}>
        {t("open")}
      </button>
    </div>
  );
}

function Availability() {
  const t = useTranslations("support.widget");
  const c = useContainer();
  const q = useApiQuery(["support", "availability", "GENERAL"], () => c.support.availability("GENERAL"), { staleTime: 60_000 });
  if (q.isPending) return <p className="ce-small ce-muted">{t("checking")}</p>;
  if (q.error || !q.data) return <p className="ce-small ce-muted">{t("unknown")}</p>;
  return (
    <p className="ce-small" role="status">
      {q.data.online ? t("online") : t("offline", { hours: q.data.hours || t("hoursUnknown") })}
    </p>
  );
}
