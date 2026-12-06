"use client";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Skeleton } from "@/presentation/design-system/components";
import { TextField } from "@/presentation/design-system/form";
import { useContainer } from "@/presentation/hooks/use-container";
import { Link } from "@/presentation/i18n/navigation";

export function VerifyEmail() {
  const t = useTranslations("auth.verify");
  const c = useContainer();
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"idle" | "pending" | "ok" | "failed">(token ? "pending" : "idle");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    c.auth.verifyEmail(token).then(() => setState("ok"), () => setState("failed"));
  }, [token, c]);
  return (
    <div className="ce-container ce-section ce-stack" style={{ maxWidth: 560 }}>
      <h1>{t("title")}</h1>
      {state === "pending" && <Skeleton label={t("pending")} lines={2} />}
      {state === "ok" && (
        <Alert tone="success" role="status" title={t("ok")}>
          <Link href="/login">{t("login")}</Link>
        </Alert>
      )}
      {state === "failed" && <Alert tone="danger" role="alert" title={t("failed")} />}
      {(state === "idle" || state === "failed") && (
        <form
          className="ce-card ce-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await c.auth.resendVerification(email).catch(() => undefined);
            setSent(true);
          }}
        >
          <p>{t("resendIntro")}</p>
          <TextField label={t("email")} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit">{t("resend")}</Button>
          {sent && <Alert tone="info" role="status">{t("sent")}</Alert>}
        </form>
      )}
    </div>
  );
}
