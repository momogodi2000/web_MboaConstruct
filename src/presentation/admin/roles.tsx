"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { DenialNotice } from "@/presentation/access/denial-notice";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { SelectField, TextField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

/** Standard roles (M1-09) and custom roles (M1-10, Business plan and above). */
export function AdminRoles() {
  const t = useTranslations("admin.roles");
  const ts = useTranslations("admin.seats");
  const c = useContainer();
  const w = useWorkspace();
  const key = ["admin", w.orgId, "roles"];
  const roles = useApiQuery(key, () => c.orgAdmin.roles(w.orgId));
  const custom = w.decision("M1-10", true);
  const [form, setForm] = useState({ key: "", name: "", seat: "full" });
  const [notice, setNotice] = useState<string | null>(null);
  const create = useApiMutation(() => c.orgAdmin.createRole(w.orgId, form.key, form.name, form.seat), [key], (r) => {
    setNotice(t("created", { name: r.name }));
    setForm({ key: "", name: "", seat: "full" });
  });
  const remove = useApiMutation((id: string) => c.orgAdmin.deleteRole(w.orgId, id), [key], () => setNotice(t("deleted")));
  const fields = useFieldErrors(create.lastError);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <MutationError error={remove.lastError} orgId={w.orgId} canManageBilling />
      <AsyncContent query={roles} orgId={w.orgId}>
        {(rows) => (
          <DataTable
            caption={t("caption")}
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              { key: "name", header: t("name"), cell: (r) => r.name },
              { key: "key", header: t("key"), cell: (r) => <code>{r.key}</code> },
              { key: "type", header: t("type"), cell: (r) => <Badge tone={r.isSystem ? "neutral" : "info"}>{r.isSystem ? t("system") : t("custom")}</Badge> },
              { key: "seat", header: t("seat"), cell: (r) => (["full", "light", "guest"].includes(r.defaultSeatType) ? ts(r.defaultSeatType as "full") : r.defaultSeatType) },
              { key: "surface", header: t("surface"), cell: (r) => (r.isPortalOnly ? t("webOnly") : r.isDesktopAllowed ? t("desktopAndWeb") : t("webOnly")) },
              {
                key: "actions",
                header: t("actions"),
                cell: (r) =>
                  r.isSystem ? null : (
                    <Button size="small" variant="secondary" onClick={() => remove.mutate(r.id)} aria-label={t("deleteFor", { name: r.name })}>
                      {t("delete")}
                    </Button>
                  ),
              },
            ]}
          />
        )}
      </AsyncContent>
      <Card title={t("createTitle")} style={{ marginTop: 16 }}>
        {custom.allowed ? (
          <form
            className="ce-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setNotice(null);
              create.mutate(undefined);
            }}
          >
            <TextField label={t("name")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={fields.name} required />
            <TextField label={t("key")} hint={t("keyHint")} value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} error={fields.key} required />
            <SelectField
              label={t("seat")}
              value={form.seat}
              onChange={(e) => setForm({ ...form, seat: e.target.value })}
              options={(["full", "light", "guest"] as const).map((s) => ({ value: s, label: ts(s) }))}
            />
            <MutationError error={create.lastError} inlineFields={["name", "key"]} orgId={w.orgId} canManageBilling />
            <Button type="submit" busy={create.isPending}>
              {t("create")}
            </Button>
          </form>
        ) : (
          <DenialNotice reason={custom.denial ?? "permission"} featureId="M1-10" orgId={w.orgId} canManageBilling />
        )}
      </Card>
    </>
  );
}
