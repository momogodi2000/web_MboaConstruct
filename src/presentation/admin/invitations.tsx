"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { assignableRoles } from "@/domain/admin/rules";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { SelectField, TextField } from "@/presentation/design-system/form";
import { formatDate, statusTone } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

/** Invitations by e-mail with a role (M1-08). Seat limits are enforced by the API (quota denial). */
export function AdminInvitations() {
  const t = useTranslations("admin.invitations");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const key = ["admin", w.orgId, "invitations"];
  const paged = usePaged(key, (p) => c.orgAdmin.invitations(w.orgId, p));
  const roles = useApiQuery(["admin", w.orgId, "roles"], () => c.orgAdmin.roles(w.orgId));
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const invite = useApiMutation((v: { email: string; role: string }) => c.orgAdmin.invite(w.orgId, v.email, v.role), [key], () => {
    setNotice(t("sent", { email }));
    setEmail("");
  });
  const revoke = useApiMutation((id: string) => c.orgAdmin.revokeInvitation(w.orgId, id), [key], () => setNotice(t("revoked")));
  const fields = useFieldErrors(invite.lastError);
  const options = [{ value: "", label: t("chooseRole") }, ...assignableRoles(roles.data ?? []).filter((r) => r.code !== "AO").map((r) => ({ value: r.key, label: r.name }))];
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Card title={t("new")}>
        <form
          className="ce-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setNotice(null);
            invite.mutate({ email, role });
          }}
        >
          <TextField label={t("email")} type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} error={fields.email} required />
          <SelectField label={t("role")} options={options} value={role} onChange={(e) => setRole(e.target.value)} error={fields.role} required />
          <MutationError error={invite.lastError} inlineFields={["email", "role"]} orgId={w.orgId} />
          <Button type="submit" busy={invite.isPending}>
            {t("send")}
          </Button>
        </form>
      </Card>
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <MutationError error={revoke.lastError} orgId={w.orgId} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(i) => i.id}
        orgId={w.orgId}
        empty={t("none")}
        columns={[
          { key: "email", header: t("email"), cell: (i) => i.email },
          { key: "role", header: t("role"), cell: (i) => i.roleName },
          { key: "status", header: t("status"), cell: (i) => <Badge tone={statusTone(i.status)}>{t(`status_${i.status}`)}</Badge> },
          { key: "expires", header: t("expires"), cell: (i) => formatDate(i.expiresAt, locale) },
          {
            key: "actions",
            header: t("actions"),
            cell: (i) =>
              i.status === "pending" ? (
                <Button size="small" variant="secondary" busy={revoke.isPending && revoke.variables === i.id} onClick={() => revoke.mutate(i.id)} aria-label={t("revokeFor", { email: i.email })}>
                  {t("revoke")}
                </Button>
              ) : null,
          },
        ]}
      />
    </>
  );
}
