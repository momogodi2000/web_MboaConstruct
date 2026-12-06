"use client";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { type LoginSession } from "@/domain/identity/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { ConfirmDialog } from "@/presentation/design-system/dialog";
import { TextField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { formatDateTime } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { useRouter } from "@/presentation/i18n/navigation";

type Setup = { kind: "totp"; secret: string } | { kind: "email"; sentTo: string };

function MfaCard() {
  const t = useTranslations("account.security");
  const c = useContainer();
  const status = useApiQuery(["mfa"], () => c.account.mfaStatus());
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [disable, setDisable] = useState({ open: false, code: "", password: "" });
  const startTotp = useApiMutation(() => c.account.startTotp(), [], (s) => setSetup({ kind: "totp", secret: s.secret }));
  const startEmail = useApiMutation(() => c.account.startEmailMfa(), [], (s) => setSetup({ kind: "email", sentTo: s.sentTo }));
  const confirm = useApiMutation(
    (v: { kind: "totp" | "email"; code: string }) => (v.kind === "totp" ? c.account.confirmTotp(v.code) : c.account.confirmEmailMfa(v.code)),
    [["mfa"], ["me"]],
    (codes) => {
      setRecovery(codes);
      setSetup(null);
      setCode("");
    },
  );
  const off = useApiMutation((v: { code?: string; password?: string }) => c.account.disableMfa(v), [["mfa"], ["me"]], () => setDisable({ open: false, code: "", password: "" }));
  return (
    <Card title={t("mfaTitle")}>
      <AsyncContent query={status}>
        {(s) => (
          <div className="ce-stack">
            <p>{s.enabled ? <Badge tone="success">{t("mfaOn", { method: s.method })}</Badge> : <Badge tone="warning">{t("mfaOff")}</Badge>}</p>
            {s.enabled && <p className="ce-small ce-muted">{t("recoveryLeft", { count: s.recoveryCodesRemaining })}</p>}
            {recovery && (
              <Alert tone="success" title={t("recoveryTitle")} role="status">
                <p>{t("recoveryBody")}</p>
                <ul className="ce-data">
                  {recovery.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </Alert>
            )}
            {!s.enabled && !setup && (
              <div className="ce-row">
                <Button onClick={() => startTotp.mutate(undefined)} busy={startTotp.isPending}>
                  {t("setupTotp")}
                </Button>
                <Button variant="secondary" onClick={() => startEmail.mutate(undefined)} busy={startEmail.isPending}>
                  {t("setupEmail")}
                </Button>
              </div>
            )}
            {setup && (
              <form
                className="ce-stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  confirm.mutate({ kind: setup.kind, code });
                }}
              >
                {setup.kind === "totp" ? (
                  <>
                    <p>{t("totpIntro")}</p>
                    <p className="ce-data" style={{ wordBreak: "break-all" }}>
                      {setup.secret}
                    </p>
                  </>
                ) : (
                  <p>{t("emailIntro", { email: setup.sentTo })}</p>
                )}
                <TextField label={t("code")} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} error={confirm.lastError ? t("badCode") : undefined} />
                <div className="ce-row">
                  <Button type="submit" busy={confirm.isPending}>
                    {t("confirm")}
                  </Button>
                  <Button variant="ghost" onClick={() => setSetup(null)}>
                    {t("cancel")}
                  </Button>
                </div>
              </form>
            )}
            {s.enabled && (
              <div>
                <Button variant="danger" onClick={() => setDisable({ ...disable, open: true })}>
                  {t("disable")}
                </Button>
              </div>
            )}
            <ConfirmDialog
              open={disable.open}
              title={t("disableTitle")}
              danger
              busy={off.isPending}
              confirmLabel={t("disable")}
              cancelLabel={t("cancel")}
              onCancel={() => setDisable({ open: false, code: "", password: "" })}
              onConfirm={() => off.mutate({ code: disable.code || undefined, password: disable.password || undefined })}
              message={
                <div className="ce-stack">
                  <p>{t("disableBody")}</p>
                  <TextField label={t("code")} value={disable.code} onChange={(e) => setDisable({ ...disable, code: e.target.value })} />
                  <TextField label={t("password")} type="password" autoComplete="current-password" value={disable.password} onChange={(e) => setDisable({ ...disable, password: e.target.value })} />
                  {off.lastError && (
                    <p className="ce-field__error" role="alert">
                      {off.lastError.message}
                    </p>
                  )}
                </div>
              }
            />
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}

function SessionsCard() {
  const t = useTranslations("account.security");
  const locale = useLocale();
  const c = useContainer();
  const sessions = useApiQuery(["sessions"], () => c.account.sessions());
  const revoke = useApiMutation((id: string) => c.account.revokeSession(id), [["sessions"]]);
  const router = useRouter();
  const qc = useQueryClient();
  const all = useApiMutation(() => c.account.logoutAll().then(() => c.auth.logout().catch(() => undefined)), [], () => {
    qc.clear();
    router.replace("/login");
    router.refresh();
  });
  return (
    <Card
      title={t("sessionsTitle")}
      actions={
        <Button variant="secondary" size="small" busy={all.isPending} onClick={() => all.mutate(undefined)}>
          {t("logoutAll")}
        </Button>
      }
    >
      <AsyncContent query={sessions}>
        {(rows) => (
          <DataTable<LoginSession>
            caption={t("sessionsCaption")}
            rows={rows}
            rowKey={(r) => r.id}
            empty={t("noSessions")}
            columns={[
              { key: "device", header: t("device"), cell: (r) => r.deviceLabel || "—" },
              { key: "ip", header: t("ip"), cell: (r) => r.ipAddress ?? "—" },
              { key: "seen", header: t("lastSeen"), cell: (r) => formatDateTime(r.lastSeenAt, locale) },
              {
                key: "a",
                header: t("actions"),
                cell: (r) =>
                  r.isActive ? (
                    <Button size="small" variant="ghost" onClick={() => revoke.mutate(r.id)}>
                      {t("revoke")}
                    </Button>
                  ) : (
                    <Badge>{t("revoked")}</Badge>
                  ),
              },
            ]}
          />
        )}
      </AsyncContent>
    </Card>
  );
}

export function AccountSecurity() {
  const t = useTranslations("account.security");
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="ce-stack">
        <MfaCard />
        <SessionsCard />
      </div>
    </>
  );
}
