"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { assignableRoles, canChangeRole, canRemoveMember } from "@/domain/admin/rules";
import { type OrgMember } from "@/domain/admin/types";
import { MutationError } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, PageHeader } from "@/presentation/design-system/components";
import { ConfirmDialog } from "@/presentation/design-system/dialog";
import { TextField } from "@/presentation/design-system/form";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

/** Members and seats (M1-08, M8-01). Role changes carry If-Match; a 409 shows the conflict. */
export function AdminMembers() {
  const t = useTranslations("admin.members");
  const ts = useTranslations("admin.seats");
  const c = useContainer();
  const w = useWorkspace();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState("");
  const key = ["admin", w.orgId, "members", applied];
  const paged = usePaged(key, (p) => c.orgAdmin.members(w.orgId, p, applied));
  const roles = useApiQuery(["admin", w.orgId, "roles"], () => c.orgAdmin.roles(w.orgId));
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<OrgMember | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const change = useApiMutation(
    (v: { member: OrgMember; role: string }) => c.orgAdmin.changeRole(w.orgId, v.member, v.role),
    [key, ["workspace", w.orgId], ["admin", w.orgId, "audit"]],
    (m) => {
      setNotice(t("saved", { name: `${m.firstName} ${m.lastName}` }));
      setDraft((d) => {
        const next = { ...d };
        delete next[m.id];
        return next;
      });
    },
  );
  const remove = useApiMutation((m: OrgMember) => c.orgAdmin.removeMember(w.orgId, m.id), [key], () => {
    setRemoving(null);
    setNotice(t("removed"));
  });
  const options = assignableRoles(roles.data ?? []).map((r) => ({ value: r.key, label: r.name }));
  const reload = () => {
    change.clearError();
    setDraft({});
    void qc.invalidateQueries({ queryKey: key });
  };
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <form
        className="ce-row"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          paged.setPage(1);
          setApplied(search.trim());
        }}
      >
        <TextField label={t("search")} value={search} onChange={(e) => setSearch(e.target.value)} type="search" />
        <Button type="submit" variant="secondary">
          {t("searchAction")}
        </Button>
      </form>
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <MutationError error={change.lastError ?? remove.lastError} onReload={reload} orgId={w.orgId} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(m) => m.id}
        orgId={w.orgId}
        columns={[
          { key: "name", header: t("name"), cell: (m) => `${m.firstName} ${m.lastName}`.trim() || m.email },
          { key: "email", header: t("email"), cell: (m) => m.email },
          {
            key: "role",
            header: t("role"),
            cell: (m) =>
              canChangeRole(m) ? (
                <select
                  className="ce-select"
                  aria-label={t("roleFor", { name: m.email })}
                  value={draft[m.id] ?? m.roleKey}
                  onChange={(e) => setDraft((d) => ({ ...d, [m.id]: e.target.value }))}
                  style={{ minWidth: 180 }}
                >
                  {(options.some((o) => o.value === m.roleKey) ? options : [{ value: m.roleKey, label: m.roleName }, ...options]).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <>
                  {m.roleName} {m.isBillingOwner && <Badge tone="info">{t("billingOwner")}</Badge>}
                </>
              ),
          },
          { key: "seat", header: t("seat"), cell: (m) => ts(m.seatType) },
          { key: "status", header: t("status"), cell: (m) => <Badge tone={m.status === "active" ? "success" : "danger"}>{t(`status_${m.status}`)}</Badge> },
          {
            key: "actions",
            header: t("actions"),
            cell: (m) => (
              <div className="ce-row" style={{ gap: 8 }}>
                {canChangeRole(m) && (
                  <Button size="small" disabled={!draft[m.id] || draft[m.id] === m.roleKey} busy={change.isPending && change.variables?.member.id === m.id} onClick={() => change.mutate({ member: m, role: draft[m.id]! })}>
                    {t("save")}
                  </Button>
                )}
                {canRemoveMember(m) && (
                  <Button size="small" variant="secondary" onClick={() => setRemoving(m)} aria-label={t("removeFor", { name: m.email })}>
                    {t("remove")}
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />
      <ConfirmDialog
        open={!!removing}
        title={t("removeTitle")}
        message={t("removeBody", { name: removing?.email ?? "" })}
        confirmLabel={t("confirmRemove")}
        cancelLabel={t("cancel")}
        danger
        busy={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}
