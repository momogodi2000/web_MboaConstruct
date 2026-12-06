"use client";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { type User } from "@/domain/identity/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { Alert, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { SelectField, TextField } from "@/presentation/design-system/form";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";

const ZONES = ["Africa/Douala", "Africa/Lagos", "Africa/Abidjan", "Africa/Dakar", "Africa/Libreville", "Europe/Paris", "UTC"];

function ProfileForm({ user }: { user: User }) {
  const t = useTranslations("account.profile");
  const c = useContainer();
  const [form, setForm] = useState({ firstName: user.firstName, lastName: user.lastName, preferredLanguage: user.preferredLanguage, timezone: user.timezone });
  const [saved, setSaved] = useState(false);
  const m = useApiMutation((v: typeof form) => c.account.updateProfile(v), [["me"]], () => setSaved(true));
  const fields = m.lastError?.fieldMessages() ?? {};
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    m.mutate(form);
  };
  const zones = ZONES.includes(form.timezone) ? ZONES : [form.timezone, ...ZONES];
  return (
    <Card>
      <form className="ce-stack" onSubmit={submit} noValidate>
        {saved && <Alert tone="success" role="status">{t("saved")}</Alert>}
        {m.lastError && !m.lastError.fieldErrors.length && <Alert tone="danger" role="alert">{m.lastError.message}</Alert>}
        <div className="ce-grid">
          <TextField label={t("firstName")} autoComplete="given-name" value={form.firstName} error={fields.first_name} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
          <TextField label={t("lastName")} autoComplete="family-name" value={form.lastName} error={fields.last_name} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
        </div>
        <TextField label={t("email")} value={user.email} readOnly hint={t("emailHint")} />
        <div className="ce-grid">
          <SelectField
            label={t("language")}
            value={form.preferredLanguage}
            onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value as "fr" | "en" })}
            options={[
              { value: "fr", label: "Français" },
              { value: "en", label: "English" },
            ]}
          />
          <SelectField label={t("timezone")} value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} options={zones.map((z) => ({ value: z, label: z }))} />
        </div>
        <div>
          <Button type="submit" busy={m.isPending}>
            {t("save")}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function AccountProfile() {
  const t = useTranslations("account.profile");
  const c = useContainer();
  const me = useApiQuery(["me"], () => c.account.me());
  return (
    <>
      <PageHeader title={t("title")} />
      <AsyncContent query={me}>{(u) => <ProfileForm user={u} />}</AsyncContent>
    </>
  );
}
