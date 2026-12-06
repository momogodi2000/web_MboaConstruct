"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { type DeletionRequest } from "@/domain/platform/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, DefinitionList, KpiCard, PageHeader } from "@/presentation/design-system/components";
import { Dialog } from "@/presentation/design-system/dialog";
import { TextAreaField, TextField } from "@/presentation/design-system/form";
import { formatDate, formatDateTime, humanize, statusTone } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { Link } from "@/presentation/i18n/navigation";
import { sectionHref } from "@/presentation/shells/platform-shell";
import { usePlatform } from "./platform-context";

const kv = (body: Record<string, unknown>): [string, string][] =>
  Object.entries(body).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? kv(v as Record<string, unknown>).map(([k2, v2]) => [`${k}.${k2}`, v2] as [string, string]) : [[k, String(v)] as [string, string]]));

/** Super Admin home: counters of the sections the sub-role may open. */
export function PlatformDashboard() {
  const t = useTranslations("platform.dashboard");
  const tn = useTranslations("platform.nav");
  const locale = useLocale();
  const c = useContainer();
  const p = usePlatform();
  const orgs = useApiQuery(["platform", "dash", "orgs"], () => c.platform.organizations(1), { enabled: p.can("organizations") });
  const tx = useApiQuery(["platform", "dash", "tx"], () => c.platform.transactions(1), { enabled: p.can("transactions") });
  const refunds = useApiQuery(["platform", "dash", "refunds"], () => c.platform.refunds(1), { enabled: p.can("refunds") });
  const deletions = useApiQuery(["platform", "dash", "deletions"], () => c.platform.deletionRequests(1), { enabled: p.can("deletions") });
  const backups = useApiQuery(["platform", "dash", "backups"], () => c.platform.backupStatus(), { enabled: p.can("backups") });
  const health = useApiQuery(["platform", "dash", "health"], () => c.platform.health());
  const pendingRefunds = refunds.data?.items.filter((r) => r.status === "pending_second_approval" || r.status === "manual_required").length;
  const failedTx = tx.data?.items.filter((x) => /fail/i.test(x.status)).length;
  const pendingDeletions = deletions.data?.items.filter((d) => d.status === "pending").length;
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="ce-grid">
        {p.can("organizations") && <KpiCard label={t("organizations")} value={orgs.data?.count ?? "…"} />}
        {p.can("transactions") && <KpiCard label={t("transactions")} value={tx.data?.count ?? "…"} hint={failedTx !== undefined ? t("failed", { n: failedTx }) : undefined} />}
        {p.can("refunds") && <KpiCard label={t("refundsPending")} value={pendingRefunds ?? "…"} />}
        {p.can("deletions") && <KpiCard label={t("deletionsPending")} value={pendingDeletions ?? "…"} />}
        <KpiCard label={t("health")} value={health.data ? (health.data.ready ? t("ready") : t("notReady")) : "…"} />
        {p.can("backups") && <KpiCard label={t("lastBackup")} value={typeof backups.data?.last_success_at === "string" ? formatDate(backups.data.last_success_at, locale) : "…"} />}
      </div>
      <Card title={t("sections")} style={{ marginTop: 16 }}>
        <ul className="ce-row" style={{ listStyle: "none", padding: 0, margin: 0, gap: 16 }}>
          {p.sections
            .filter((s) => s !== "dashboard")
            .map((s) => (
              <li key={s}>
                <Link href={sectionHref(s)}>{tn(s)}</Link>
              </li>
            ))}
        </ul>
      </Card>
    </>
  );
}

/** Organizations on the platform (read). Contract gap: no platform-wide user directory endpoint. */
export function PlatformOrganizations() {
  const t = useTranslations("platform.organizations");
  const locale = useLocale();
  const c = useContainer();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const paged = usePaged(["platform", "organizations", search], (n) => c.platform.organizations(n, search));
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <form
        role="search"
        className="ce-row"
        onSubmit={(e) => {
          e.preventDefault();
          paged.setPage(1);
          setSearch(q.trim());
        }}
      >
        <TextField label={t("search")} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button type="submit" variant="secondary">
          {t("searchAction")}
        </Button>
      </form>
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(o) => o.id}
        columns={[
          { key: "name", header: t("name"), cell: (o) => o.name },
          { key: "slug", header: t("slug"), cell: (o) => <code>{o.slug}</code> },
          { key: "country", header: t("country"), cell: (o) => `${o.country} · ${o.currency}` },
          { key: "state", header: t("state"), cell: (o) => <Badge tone={o.isActive ? "success" : "danger"}>{o.isActive ? t("active") : t("inactive")}</Badge> },
          { key: "created", header: t("created"), cell: (o) => formatDate(o.createdAt, locale) },
        ]}
      />
      <p className="ce-muted ce-small">{t("usersGap")}</p>
    </>
  );
}

/** Account deletion requests (data-protection workflow): complete or reject with a note. */
export function PlatformDeletions() {
  const t = useTranslations("platform.deletions");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const key = ["platform", "deletions"];
  const paged = usePaged(key, (n) => c.platform.deletionRequests(n));
  const [target, setTarget] = useState<{ d: DeletionRequest; status: "completed" | "rejected" } | null>(null);
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const resolve = useApiMutation((v: { d: DeletionRequest; status: "completed" | "rejected" }) => c.platform.resolveDeletion(v.d.id, v.status, note), [key], () => {
    setTarget(null);
    setNote("");
    setNotice(t("resolved"));
  });
  const fields = useFieldErrors(resolve.lastError);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(d) => d.id}
        columns={[
          { key: "user", header: t("user"), cell: (d) => <code>{d.userId}</code> },
          { key: "reason", header: t("reason"), cell: (d) => d.reason || "—" },
          { key: "requested", header: t("requested"), cell: (d) => formatDateTime(d.requestedAt, locale) },
          { key: "status", header: t("status"), cell: (d) => <Badge tone={statusTone(d.status)}>{t(`status_${d.status}`)}</Badge> },
          {
            key: "actions",
            header: t("actions"),
            cell: (d) =>
              d.status === "pending" ? (
                <div className="ce-row" style={{ gap: 8 }}>
                  <Button size="small" variant="danger" onClick={() => setTarget({ d, status: "completed" })}>
                    {t("complete")}
                  </Button>
                  <Button size="small" variant="secondary" onClick={() => setTarget({ d, status: "rejected" })}>
                    {t("reject")}
                  </Button>
                </div>
              ) : (
                d.resolutionNote || null
              ),
          },
        ]}
      />
      <Dialog
        open={!!target}
        title={target?.status === "completed" ? t("completeTitle") : t("rejectTitle")}
        onClose={() => setTarget(null)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              {tc("cancel")}
            </Button>
            <Button variant={target?.status === "completed" ? "danger" : "primary"} busy={resolve.isPending} onClick={() => target && resolve.mutate(target)}>
              {target?.status === "completed" ? t("complete") : t("reject")}
            </Button>
          </>
        }
      >
        <p>{target?.status === "completed" ? t("completeBody") : t("rejectBody")}</p>
        <TextAreaField label={t("note")} rows={3} value={note} onChange={(e) => setNote(e.target.value)} error={fields.note} />
        <MutationError error={resolve.lastError} inlineFields={["note"]} />
      </Dialog>
    </>
  );
}

/** Database backups: status, history, on-demand backup. Restores stay an operator procedure. */
export function PlatformBackups() {
  const t = useTranslations("platform.backups");
  const locale = useLocale();
  const c = useContainer();
  const key = ["platform", "backups"];
  const status = useApiQuery([...key, "status"], () => c.platform.backupStatus());
  const paged = usePaged(key, (n) => c.platform.backups(n));
  const [notice, setNotice] = useState<string | null>(null);
  const start = useApiMutation(() => c.platform.startBackup(), [key], () => setNotice(t("started")));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("intro")}
        actions={
          <Button busy={start.isPending} onClick={() => start.mutate(undefined)}>
            {t("start")}
          </Button>
        }
      />
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <MutationError error={start.lastError} />
      <Card title={t("status")}>
        <AsyncContent query={status}>{(s) => <DefinitionList items={kv(s).map(([k, v]) => [humanize(k), /T\d\d:/.test(v) ? formatDateTime(v, locale) : v] as const)} />}</AsyncContent>
      </Card>
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(b) => b.id}
        columns={[
          { key: "date", header: t("date"), cell: (b) => formatDateTime(b.createdAt, locale) },
          { key: "kind", header: t("kind"), cell: (b) => humanize(b.kind) },
          { key: "status", header: t("state"), cell: (b) => <Badge tone={b.status === "success" ? "success" : statusTone(b.status)}>{humanize(b.status)}</Badge> },
          { key: "size", header: t("size"), numeric: true, cell: (b) => (b.sizeBytes ? `${(b.sizeBytes / 1_000_000).toFixed(0)} Mo` : "—") },
          { key: "enc", header: t("encrypted"), cell: (b) => (b.isEncrypted ? t("yes") : t("no")) },
          { key: "error", header: t("error"), cell: (b) => b.errorMessage || "—" },
        ]}
      />
    </>
  );
}

/** API readiness and payment providers' health (untyped bodies shown as key/value). */
export function PlatformHealth() {
  const t = useTranslations("platform.health");
  const c = useContainer();
  const p = usePlatform();
  const api = useApiQuery(["platform", "health"], () => c.platform.health());
  const payments = useApiQuery(["platform", "payments-health"], () => c.platform.paymentsHealth(), { enabled: p.can("transactions") });
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="ce-grid ce-grid--wide">
        <Card title={t("api")}>
          <AsyncContent query={api}>
            {(h) => (
              <>
                <Badge tone={h.ready ? "success" : "danger"}>{h.ready ? t("ready") : t("notReady")}</Badge>
                <DefinitionList items={Object.entries(h.checks).map(([k, v]) => [humanize(k), v] as const)} />
              </>
            )}
          </AsyncContent>
        </Card>
        {p.can("transactions") && (
          <Card title={t("payments")}>
            <AsyncContent query={payments}>{(b) => <DefinitionList items={kv(b).map(([k, v]) => [k, v] as const)} />}</AsyncContent>
          </Card>
        )}
      </div>
    </>
  );
}
