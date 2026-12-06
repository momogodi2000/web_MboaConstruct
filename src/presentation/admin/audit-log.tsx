"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { type AuditFilter } from "@/domain/admin/types";
import { PagedTable } from "@/presentation/access/paged-table";
import { Button, PageHeader } from "@/presentation/design-system/components";
import { TextField } from "@/presentation/design-system/form";
import { formatDateTime } from "@/presentation/format";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";

const EMPTY = { action: "", actor: "", objectType: "", dateFrom: "", dateTo: "" };

/**
 * Immutable audit trail with filters (M8-04). Used by the organization console (scoped to one
 * organization) and by the Super Admin console (all organizations).
 */
export function AuditLog({ orgId }: { orgId?: string }) {
  const t = useTranslations("admin.audit");
  const locale = useLocale();
  const c = useContainer();
  const [draft, setDraft] = useState(EMPTY);
  const [filter, setFilter] = useState<AuditFilter>(orgId ? { organization: orgId } : {});
  const paged = usePaged(["audit", orgId ?? "platform", filter], (p) => c.orgAdmin.audit(filter, p));
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value });
  return (
    <>
      <PageHeader title={t("title")} description={orgId ? t("intro") : t("introPlatform")} />
      <form
        aria-label={t("filters")}
        className="ce-grid"
        style={{ alignItems: "end", marginBottom: 16 }}
        onSubmit={(e) => {
          e.preventDefault();
          paged.setPage(1);
          setFilter({ ...draft, organization: orgId });
        }}
      >
        <TextField label={t("action")} value={draft.action} onChange={set("action")} placeholder="membership.role_changed" />
        <TextField label={t("actor")} value={draft.actor} onChange={set("actor")} />
        <TextField label={t("objectType")} value={draft.objectType} onChange={set("objectType")} />
        <TextField label={t("from")} type="date" value={draft.dateFrom} onChange={set("dateFrom")} />
        <TextField label={t("to")} type="date" value={draft.dateTo} onChange={set("dateTo")} />
        <div className="ce-row">
          <Button type="submit">{t("apply")}</Button>
          <Button
            variant="ghost"
            onClick={() => {
              setDraft(EMPTY);
              paged.setPage(1);
              setFilter(orgId ? { organization: orgId } : {});
            }}
          >
            {t("reset")}
          </Button>
        </div>
      </form>
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(a) => a.id}
        orgId={orgId}
        columns={[
          { key: "when", header: t("when"), cell: (a) => formatDateTime(a.createdAt, locale) },
          { key: "action", header: t("action"), cell: (a) => <code>{a.action}</code> },
          { key: "actor", header: t("actor"), cell: (a) => a.actorEmail || "—" },
          ...(orgId ? [] : [{ key: "org", header: t("organization"), cell: (a: { organizationName: string }) => a.organizationName || "—" }]),
          { key: "object", header: t("object"), cell: (a) => `${a.objectType} ${a.objectId}` },
          { key: "ip", header: t("ip"), cell: (a) => a.sourceIp ?? "—" },
        ]}
      />
    </>
  );
}
