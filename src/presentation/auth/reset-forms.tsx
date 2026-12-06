"use client";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { isDomainError } from "@/domain/shared/errors";
import { Alert, Button } from "@/presentation/design-system/components";
import { TextField } from "@/presentation/design-system/form";
import { useContainer } from "@/presentation/hooks/use-container";
import { Link } from "@/presentation/i18n/navigation";

export function ResetRequestForm() {
  const t = useTranslations("auth.reset");
  const c = useContainer();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    // The answer is the same whether the address exists or not (no account enumeration).
    await c.auth.requestPasswordReset(email).catch(() => undefined);
    setBusy(false);
    setSent(true);
  };
  return (
    <div className="ce-container ce-section" style={{ maxWidth: 480 }}>
      <form className="ce-card ce-stack" onSubmit={submit}>
        <h1>{t("title")}</h1>
        <p className="ce-muted">{t("intro")}</p>
        <TextField label={t("email")} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Button type="submit" busy={busy}>{t("submit")}</Button>
        {sent && <Alert tone="info" role="status">{t("sent")}</Alert>}
        <p className="ce-small"><Link href="/login">{t("back")}</Link></p>
      </form>
    </div>
  );
}

export function ResetConfirmForm() {
  const t = useTranslations("auth.reset");
  const tv = useTranslations("validation");
  const c = useContainer();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "ok" | "failed">("idle");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFields({});
    try {
      await c.auth.confirmPasswordReset(token, password, confirm);
      setState("ok");
    } catch (err) {
      if (isDomainError(err) && err.fieldErrors.length) {
        const m = err.fieldMessages();
        setFields(Object.fromEntries(Object.entries(m).map(([k, v]) => [k === "new_password" ? "password" : k, tv.has(v) ? tv(v) : v])));
      } else setState("failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ce-container ce-section" style={{ maxWidth: 480 }}>
      <form className="ce-card ce-stack" onSubmit={submit} noValidate>
        <h1>{t("confirmTitle")}</h1>
        {state === "ok" && <Alert tone="success" role="status" title={t("done")}><Link href="/login">{t("back")}</Link></Alert>}
        {state === "failed" && <Alert tone="danger" role="alert">{t("failed")}</Alert>}
        {(fields._ || fields.token) && <Alert tone="danger" role="alert">{fields._ ?? fields.token}</Alert>}
        <TextField label={t("newPassword")} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={fields.password} />
        <TextField label={t("confirm")} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={fields.passwordConfirm} />
        <Button type="submit" busy={busy} disabled={!token}>{t("confirmSubmit")}</Button>
      </form>
    </div>
  );
}
