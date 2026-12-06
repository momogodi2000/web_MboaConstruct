"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { type OrganizationProfile, type OrganizationProfileInput } from "@/domain/admin/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { Alert, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { TextAreaField, TextField } from "@/presentation/design-system/form";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

const FIELDS = ["name", "legalName", "email", "phone", "niu", "rccm", "country", "currency"] as const;
const API: Record<(typeof FIELDS)[number] | "address", string> = {
  name: "name",
  legalName: "legal_name",
  email: "email",
  phone: "phone",
  niu: "niu",
  rccm: "rccm",
  country: "country",
  currency: "currency",
  address: "address",
};

/** Organization identity used on invoices and documents (M8-01). */
export function AdminProfile() {
  const t = useTranslations("admin.profile");
  const c = useContainer();
  const w = useWorkspace();
  const q = useApiQuery(["admin", w.orgId, "profile"], () => c.orgAdmin.profile(w.orgId));
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <AsyncContent query={q} orgId={w.orgId}>
        {(p) => <ProfileForm initial={p} />}
      </AsyncContent>
    </>
  );
}

function ProfileForm({ initial }: { initial: OrganizationProfile }) {
  const t = useTranslations("admin.profile");
  const c = useContainer();
  const w = useWorkspace();
  const [draft, setDraft] = useState<OrganizationProfileInput>(() => {
    const { id: _id, slug: _slug, isActive: _active, ...rest } = initial;
    return rest;
  });
  const [saved, setSaved] = useState(false);
  const save = useApiMutation((d: OrganizationProfileInput) => c.orgAdmin.updateProfile(w.orgId, d), [["admin", w.orgId, "profile"], ["workspace", w.orgId]], () => setSaved(true));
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
        {FIELDS.map((f) => (
          <TextField
            key={f}
            label={t(f)}
            value={draft[f]}
            type={f === "email" ? "email" : f === "phone" ? "tel" : "text"}
            onChange={(e) => setDraft({ ...draft, [f]: e.target.value })}
            error={fields[API[f]]}
            required={f === "name"}
          />
        ))}
        <TextAreaField label={t("address")} value={draft.address} rows={3} onChange={(e) => setDraft({ ...draft, address: e.target.value })} error={fields.address} />
        <MutationError error={save.lastError} inlineFields={Object.values(API)} orgId={w.orgId} />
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
