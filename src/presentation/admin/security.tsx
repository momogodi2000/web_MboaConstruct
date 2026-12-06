"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { type SecurityPolicy } from "@/domain/admin/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { Alert, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { CheckboxField, TextField } from "@/presentation/design-system/form";
import { formatDateTime } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

type Draft = { enforceTwoFactor: boolean; sessionTtlHours: string; minPasswordLength: string; requireComplexPassword: boolean };

const toDraft = (p: SecurityPolicy): Draft => ({
  enforceTwoFactor: p.enforceTwoFactor,
  sessionTtlHours: String(p.sessionTtlHours),
  minPasswordLength: String(p.minPasswordLength),
  requireComplexPassword: p.requireComplexPassword,
});

/** Organization security policy (M1-11): forced 2FA, session lifetime, password rules. */
export function AdminSecurity() {
  const t = useTranslations("admin.security");
  const c = useContainer();
  const w = useWorkspace();
  const q = useApiQuery(["admin", w.orgId, "security"], () => c.orgAdmin.securityPolicy(w.orgId));
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <AsyncContent query={q} orgId={w.orgId} canManageBilling>
        {(p) => <SecurityForm policy={p} />}
      </AsyncContent>
    </>
  );
}

function SecurityForm({ policy }: { policy: SecurityPolicy }) {
  const t = useTranslations("admin.security");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const [draft, setDraft] = useState<Draft>(() => toDraft(policy));
  const [saved, setSaved] = useState(false);
  const save = useApiMutation(
    (d: Draft) =>
      c.orgAdmin.updateSecurityPolicy(w.orgId, {
        enforceTwoFactor: d.enforceTwoFactor,
        sessionTtlHours: Number(d.sessionTtlHours),
        minPasswordLength: Number(d.minPasswordLength),
        requireComplexPassword: d.requireComplexPassword,
      }),
    [["admin", w.orgId, "security"]],
    () => setSaved(true),
  );
  const fields = useFieldErrors(save.lastError);
  return (
    <Card>
      <form
        className="ce-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setSaved(false);
          save.mutate(draft);
        }}
      >
        <CheckboxField label={t("enforce2fa")} hint={t("enforce2faHint")} checked={draft.enforceTwoFactor} onChange={(e) => setDraft({ ...draft, enforceTwoFactor: e.target.checked })} />
        <TextField label={t("ttl")} hint={t("ttlHint")} type="number" inputMode="numeric" min={1} max={720} value={draft.sessionTtlHours} onChange={(e) => setDraft({ ...draft, sessionTtlHours: e.target.value })} error={fields.session_ttl_hours} />
        <TextField label={t("minLength")} hint={t("minLengthHint")} type="number" inputMode="numeric" min={8} max={128} value={draft.minPasswordLength} onChange={(e) => setDraft({ ...draft, minPasswordLength: e.target.value })} error={fields.min_password_length} />
        <CheckboxField label={t("complex")} checked={draft.requireComplexPassword} onChange={(e) => setDraft({ ...draft, requireComplexPassword: e.target.checked })} />
        {policy.updatedAt && <p className="ce-muted ce-small">{t("updated", { date: formatDateTime(policy.updatedAt, locale) })}</p>}
        <MutationError error={save.lastError} inlineFields={["session_ttl_hours", "min_password_length"]} orgId={w.orgId} canManageBilling />
        {saved && (
          <Alert tone="success" role="status">
            {t("saved")}
          </Alert>
        )}
        <Button type="submit" busy={save.isPending}>
          {t("save")}
        </Button>
      </form>
    </Card>
  );
}
