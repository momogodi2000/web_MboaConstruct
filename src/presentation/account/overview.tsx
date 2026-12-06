"use client";
import { useLocale, useTranslations } from "next-intl";
import { displayName } from "@/domain/identity/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { Badge, Card, DefinitionList, PageHeader } from "@/presentation/design-system/components";
import { formatDate } from "@/presentation/format";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { Link } from "@/presentation/i18n/navigation";

export function AccountOverview() {
  const t = useTranslations("account.overview");
  const ts = useTranslations("shell.roles");
  const locale = useLocale();
  const c = useContainer();
  const me = useApiQuery(["me"], () => c.account.me());
  const ctx = useApiQuery(["workspace", "default"], () => c.workspace.load());
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="ce-grid ce-grid--wide">
        <AsyncContent query={me}>
          {(u) => (
            <Card title={displayName(u)}>
              <DefinitionList
                items={[
                  [t("email"), <>{u.email} {u.emailVerified ? <Badge tone="success">{t("verified")}</Badge> : <Badge tone="warning">{t("unverified")}</Badge>}</>],
                  [t("mfa"), u.mfaEnabled ? <Badge tone="success">{t("mfaOn")}</Badge> : <Badge tone="warning">{t("mfaOff")}</Badge>],
                  [t("language"), u.preferredLanguage.toUpperCase()],
                  [t("joined"), formatDate(u.dateJoined, locale)],
                ]}
              />
              {!u.mfaEnabled && (
                <p className="ce-small">
                  <Link href="/account/security">{t("enableMfa")}</Link>
                </p>
              )}
            </Card>
          )}
        </AsyncContent>
        <AsyncContent query={ctx}>
          {(w) => (
            <Card title={t("organizations")}>
              {w.memberships.length === 0 ? (
                <p className="ce-muted">
                  {t("noOrganization")} <Link href="/account/invitations">{t("seeInvitations")}</Link>
                </p>
              ) : (
                <ul className="ce-list">
                  {w.memberships.map((m) => (
                    <li key={m.organizationId} className="ce-row ce-row--between">
                      <Link href={`/workspace/${m.organizationId}`}>{m.organizationName}</Link>
                      <Badge tone="info">{ts.has(m.roleCode) ? ts(m.roleCode) : m.roleCode}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </AsyncContent>
      </div>
    </>
  );
}
