"use client";
import { useLocale, useTranslations } from "next-intl";
import { usageLevel, usagePercent } from "@/domain/billing/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { Badge, Card, DefinitionList, PageHeader, ProgressBar } from "@/presentation/design-system/components";
import { formatDate, humanize, statusTone } from "@/presentation/format";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { Link } from "@/presentation/i18n/navigation";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

/** Organization console home: subscription state, consumption against plan limits (M8-06/M8-07). */
export function AdminOverview() {
  const t = useTranslations("admin.overview");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const sub = useApiQuery(["admin", w.orgId, "subscription"], () => c.billing.subscription(w.orgId));
  const usage = useApiQuery(["admin", w.orgId, "usage"], () => c.billing.usage(w.orgId));
  const base = `/admin/${w.orgId}`;
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="ce-grid ce-grid--wide">
        <Card title={t("subscription")}>
          <AsyncContent query={sub} orgId={w.orgId}>
            {(s) =>
              s ? (
                <>
                  <DefinitionList
                    items={[
                      [t("plan"), s.planName],
                      [t("status"), <Badge key="s" tone={statusTone(s.status)}>{humanize(s.status)}</Badge>],
                      [t("periodEnd"), formatDate(s.currentPeriodEnd, locale)],
                    ]}
                  />
                  <Link href={`${base}/billing`}>{t("manage")}</Link>
                </>
              ) : (
                <p>{t("noSubscription")}</p>
              )
            }
          </AsyncContent>
        </Card>
        <Card title={t("usage")}>
          <AsyncContent query={usage} orgId={w.orgId}>
            {(meters) => (
              <ul className="ce-stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {meters.map((m) => {
                  const level = usageLevel(m);
                  const label = `${humanize(m.resource)} : ${m.used} / ${m.limit < 0 ? t("unlimited") : m.limit}`;
                  return (
                    <li key={m.id}>
                      <div className="ce-row ce-row--between">
                        <span>{label}</span>
                        {level === "warning" && <Badge tone="warning">{t("usageWarn")}</Badge>}
                        {level === "exhausted" && <Badge tone="danger">{t("usageFull")}</Badge>}
                      </div>
                      <ProgressBar value={usagePercent(m)} label={label} tone={level === "exhausted" ? "danger" : level === "warning" ? "warning" : "info"} />
                    </li>
                  );
                })}
              </ul>
            )}
          </AsyncContent>
        </Card>
      </div>
      <Card title={t("shortcuts")} style={{ marginTop: 16 }}>
        <ul className="ce-row" style={{ listStyle: "none", padding: 0, margin: 0, gap: 16 }}>
          <li><Link href={`${base}/members`}>{t("toMembers")}</Link></li>
          <li><Link href={`${base}/invitations`}>{t("toInvite")}</Link></li>
          <li><Link href={`${base}/devices`}>{t("toDevices")}</Link></li>
          <li><Link href={`${base}/audit`}>{t("toAudit")}</Link></li>
        </ul>
      </Card>
    </>
  );
}
