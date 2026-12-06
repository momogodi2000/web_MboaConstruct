"use client";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { type DomainError, isDomainError } from "@/domain/shared/errors";
import { Alert, Button } from "@/presentation/design-system/components";
import { TextField } from "@/presentation/design-system/form";
import { useContainer } from "@/presentation/hooks/use-container";
import { Link, useRouter } from "@/presentation/i18n/navigation";
import { safeNext } from "./safe-next";

function messageFor(t: (k: string) => string, e: unknown): string {
  if (!isDomainError(e)) return t("errors.generic");
  const known = ["INVALID_CREDENTIALS", "ACCOUNT_LOCKED", "EMAIL_NOT_VERIFIED", "INVALID_MFA_CODE", "MFA_CHALLENGE_EXPIRED", "WRONG_SURFACE", "RATE_LIMIT_EXCEEDED"];
  if (known.includes(e.code)) return t(`errors.${e.code}`);
  if (e.kind === "rate_limited") return t("errors.RATE_LIMIT_EXCEEDED");
  if (e.kind === "unauthenticated" || e.status === 400) return t("errors.INVALID_CREDENTIALS");
  if (e.kind === "network") return t("errors.network");
  return (e as DomainError).message || t("errors.generic");
}

/** Sign-in with the optional MFA step (TOTP or e-mail code). Tokens never reach the browser. */
export function LoginForm() {
  const t = useTranslations("auth.login");
  const c = useContainer();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [mfa, setMfa] = useState<{ challenge: string; method: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const done = () => {
    router.replace(safeNext(params.get("next")));
    router.refresh();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (!mfa) {
        const outcome = await c.auth.login(email.trim(), password);
        if (outcome.kind === "mfa_required") setMfa({ challenge: outcome.challenge, method: outcome.method });
        else done();
      } else {
        await c.auth.verifyMfa(mfa.challenge, code.replace(/\s+/g, ""));
        done();
      }
    } catch (err) {
      setError(messageFor(t, err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ce-container ce-section" style={{ maxWidth: 480 }}>
      <div className="ce-card ce-stack">
        <h1>{mfa ? t("mfaTitle") : t("title")}</h1>
        {params.get("reason") === "expired" && <Alert tone="info" role="status">{t("expired")}</Alert>}
        {error && <Alert tone="danger" role="alert">{error}</Alert>}
        {info && <Alert tone="success" role="status">{info}</Alert>}
        <form onSubmit={submit} className="ce-stack" noValidate>
          {!mfa ? (
            <>
              <TextField label={t("email")} type="email" name="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
              <TextField label={t("password")} type="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </>
          ) : (
            <>
              <p>{mfa.method === "email" ? t("mfaEmail") : t("mfaTotp")}</p>
              <TextField label={t("code")} name="code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} />
            </>
          )}
          <Button type="submit" busy={busy}>{mfa ? t("verify") : t("submit")}</Button>
        </form>
        {mfa ? (
          <div className="ce-row">
            {mfa.method === "email" && (
              <Button
                variant="ghost"
                size="small"
                onClick={async () => {
                  setError(null);
                  try {
                    await c.auth.resendMfa(mfa.challenge);
                    setInfo(t("resent"));
                  } catch (err) {
                    setError(messageFor(t, err));
                  }
                }}
              >
                {t("resend")}
              </Button>
            )}
            <Button variant="ghost" size="small" onClick={() => { setMfa(null); setCode(""); }}>{t("back")}</Button>
          </div>
        ) : (
          <p className="ce-small">
            <Link href="/reset-password">{t("forgot")}</Link> · <Link href="/register">{t("noAccount")}</Link>
          </p>
        )}
      </div>
    </div>
  );
}
