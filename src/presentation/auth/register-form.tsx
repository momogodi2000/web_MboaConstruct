"use client";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { isDomainError } from "@/domain/shared/errors";
import { Alert, Button } from "@/presentation/design-system/components";
import { CheckboxField, SelectField, TextField } from "@/presentation/design-system/form";
import { useContainer } from "@/presentation/hooks/use-container";
import { Link } from "@/presentation/i18n/navigation";

export function RegisterForm() {
  const t = useTranslations("auth.register");
  const tv = useTranslations("validation");
  const c = useContainer();
  const [form, setForm] = useState({ email: "", password: "", passwordConfirm: "", firstName: "", lastName: "", preferredLanguage: "fr" as "fr" | "en", acceptTerms: false });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string; checked?: boolean; type?: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? !!e.target.checked : e.target.value }));
  const msg = (m: string) => (tv.has(m) ? tv(m) : m);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await c.auth.register({ ...form, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Douala" });
      setDone(true);
    } catch (err) {
      if (isDomainError(err)) {
        const m = err.fieldMessages();
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(m)) mapped[k.replace(/_([a-z])/g, (_, ch: string) => ch.toUpperCase())] = msg(v);
        setFields(mapped);
        if (mapped._ || Object.keys(mapped).length === 0) setError(mapped._ ?? err.message);
      } else setError(t("error"));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="ce-container ce-section" style={{ maxWidth: 560 }}>
        <Alert tone="success" title={t("doneTitle")} role="status">
          <p>{t("doneBody", { email: form.email })}</p>
        </Alert>
      </div>
    );
  }
  return (
    <div className="ce-container ce-section" style={{ maxWidth: 560 }}>
      <form className="ce-card ce-stack" onSubmit={submit} noValidate>
        <h1>{t("title")}</h1>
        <p className="ce-muted">{t("intro")}</p>
        {error && <Alert tone="danger" role="alert">{error}</Alert>}
        <div className="ce-grid">
          <TextField label={t("firstName")} name="firstName" autoComplete="given-name" value={form.firstName} onChange={set("firstName")} error={fields.firstName} />
          <TextField label={t("lastName")} name="lastName" autoComplete="family-name" value={form.lastName} onChange={set("lastName")} error={fields.lastName} />
        </div>
        <TextField label={t("email")} type="email" name="email" autoComplete="email" required value={form.email} onChange={set("email")} error={fields.email} />
        <TextField label={t("password")} type="password" name="password" autoComplete="new-password" required value={form.password} onChange={set("password")} error={fields.password} hint={t("passwordHint")} />
        <TextField label={t("passwordConfirm")} type="password" name="passwordConfirm" autoComplete="new-password" required value={form.passwordConfirm} onChange={set("passwordConfirm")} error={fields.passwordConfirm} />
        <SelectField label={t("language")} name="preferredLanguage" value={form.preferredLanguage} onChange={set("preferredLanguage")} options={[{ value: "fr", label: "Français" }, { value: "en", label: "English" }]} />
        <CheckboxField label={<>{t("accept")} <Link href="/legal">{t("terms")}</Link></>} name="acceptTerms" checked={form.acceptTerms} onChange={set("acceptTerms")} error={fields.acceptTerms} />
        <Button type="submit" busy={busy}>{t("submit")}</Button>
        <p className="ce-small"><Link href="/login">{t("haveAccount")}</Link></p>
      </form>
    </div>
  );
}
