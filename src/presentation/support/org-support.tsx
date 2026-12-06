"use client";
import { useLocale, useTranslations } from "next-intl";
import { type AccessRequest } from "@/domain/support/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { DataTable } from "@/presentation/design-system/table";
import { formatDateTime } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { TicketStatusBadge } from "./support-center";

const ACCESS_TONE = { PENDING: "warning", APPROVED: "info", DENIED: "neutral", REVOKED: "neutral", EXPIRED: "neutral" } as const;

/**
 * /admin/[orgId]/support (support_services.md §13): requests employees shared with the
 * organization, and read-only support-access sessions to approve, deny or revoke. Employees'
 * private requests are never listed (the API filters them; nothing here can widen that).
 */
export function OrgSupport() {
  const t = useTranslations("support.org");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const key = ["support", "org", w.orgId];
  const paged = usePaged([...key, "tickets"], (p) => c.support.organizationTickets(w.orgId, p));
  const access = useApiQuery([...key, "access"], () => c.support.accessRequests(w.orgId));
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Alert tone="info">{t("privacy")}</Alert>
      <Card title={t("tickets")} style={{ marginTop: 16 }}>
        <PagedTable
          caption={t("tickets")}
          paged={paged}
          orgId={w.orgId}
          rowKey={(x) => x.id}
          empty={t("noTickets")}
          columns={[
            { key: "ref", header: t("reference"), cell: (x) => x.reference },
            { key: "subject", header: t("subject"), cell: (x) => x.subject },
            { key: "requester", header: t("requester"), cell: (x) => x.requesterName },
            { key: "status", header: t("state"), cell: (x) => <TicketStatusBadge ticket={x} /> },
            { key: "updated", header: t("updated"), cell: (x) => formatDateTime(x.updatedAt, locale) },
          ]}
        />
      </Card>
      <Card title={t("access")} style={{ marginTop: 16 }}>
        <p className="ce-muted">{t("accessIntro")}</p>
        <AsyncContent query={access} orgId={w.orgId}>
          {(list) => (
            <DataTable
              caption={t("access")}
              rows={list}
              rowKey={(a) => a.id}
              empty={t("noAccess")}
              columns={[
                { key: "ticket", header: t("reference"), cell: (a) => a.ticketReference },
                { key: "agent", header: t("agent"), cell: (a) => a.agentName },
                { key: "reason", header: t("reason"), cell: (a) => a.reason },
                { key: "scope", header: t("scope"), cell: (a) => t("readOnly", { minutes: a.durationMinutes }) },
                {
                  key: "status",
                  header: t("state"),
                  cell: (a) => (
                    <>
                      <Badge tone={ACCESS_TONE[a.status]}>{t(`accessStatus.${a.status}`)}</Badge>
                      {a.status === "APPROVED" && a.expiresAt && <span className="ce-small ce-muted"> {t("until", { date: formatDateTime(a.expiresAt, locale) })}</span>}
                    </>
                  ),
                },
                { key: "actions", header: t("actions"), cell: (a) => <AccessActions request={a} invalidate={[[...key, "access"]]} /> },
              ]}
            />
          )}
        </AsyncContent>
      </Card>
    </>
  );
}

function AccessActions({ request, invalidate }: { request: AccessRequest; invalidate: unknown[][] }) {
  const t = useTranslations("support.org");
  const c = useContainer();
  const decide = useApiMutation((d: "approve" | "deny" | "revoke") => c.support.decideAccess(request.id, d), invalidate);
  return (
    <div className="ce-row">
      {request.status === "PENDING" && (
        <>
          <Button size="small" busy={decide.isPending} onClick={() => decide.mutate("approve")} aria-label={t("approveFor", { reference: request.ticketReference })}>
            {t("approve")}
          </Button>
          <Button size="small" variant="secondary" busy={decide.isPending} onClick={() => decide.mutate("deny")} aria-label={t("denyFor", { reference: request.ticketReference })}>
            {t("deny")}
          </Button>
        </>
      )}
      {request.status === "APPROVED" && (
        <Button size="small" variant="danger" busy={decide.isPending} onClick={() => decide.mutate("revoke")} aria-label={t("revokeFor", { reference: request.ticketReference })}>
          {t("revoke")}
        </Button>
      )}
      <MutationError error={decide.lastError} />
    </div>
  );
}
