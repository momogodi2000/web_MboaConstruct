"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { type NotificationPreferences } from "@/domain/identity/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { Alert, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { CheckboxField, SelectField, TextField } from "@/presentation/design-system/form";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { WebPushToggle } from "@/presentation/notifications/web-push-toggle";

type BoolKey = "emailProjectUpdates" | "emailTaskAssigned" | "emailReportSubmitted" | "emailInvoiceUpdates" | "emailMentions" | "browserPushEnabled" | "whatsappEnabled" | "smsEnabled";

function PrefsForm({ initial }: { initial: NotificationPreferences }) {
  const t = useTranslations("account.notifications");
  const tv = useTranslations("validation");
  const c = useContainer();
  const [p, setP] = useState(initial);
  const [saved, setSaved] = useState(false);
  const m = useApiMutation((v: NotificationPreferences) => c.account.updateNotificationPreferences(v), [["prefs"]], () => setSaved(true));
  const f = m.lastError?.fieldMessages() ?? {};
  const phoneErr = f.phoneE164 ?? f.phone_e164;
  const bool = (k: BoolKey) => <CheckboxField key={k} label={t(`fields.${k}`)} checked={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.checked })} />;
  return (
    <form
      className="ce-stack"
      onSubmit={(e) => {
        e.preventDefault();
        setSaved(false);
        m.mutate(p);
      }}
      noValidate
    >
      {saved && <Alert tone="success" role="status">{t("saved")}</Alert>}
      {m.lastError && !phoneErr && <Alert tone="danger" role="alert">{m.lastError.message}</Alert>}
      <Card title={t("email")}>
        <div className="ce-stack">
          {(["emailProjectUpdates", "emailTaskAssigned", "emailReportSubmitted", "emailInvoiceUpdates", "emailMentions"] as const).map(bool)}
          <SelectField
            label={t("fields.emailDigestFrequency")}
            value={p.emailDigestFrequency}
            onChange={(e) => setP({ ...p, emailDigestFrequency: e.target.value as NotificationPreferences["emailDigestFrequency"] })}
            options={(["none", "daily", "weekly"] as const).map((v) => ({ value: v, label: t(`digest.${v}`) }))}
          />
        </div>
      </Card>
      <Card title={t("channels")}>
        <div className="ce-stack">
          {(["browserPushEnabled", "whatsappEnabled", "smsEnabled"] as const).map(bool)}
          <TextField
            label={t("fields.phoneE164")}
            type="tel"
            autoComplete="tel"
            value={p.phoneE164}
            onChange={(e) => setP({ ...p, phoneE164: e.target.value })}
            hint={t("phoneHint")}
            error={phoneErr ? (tv.has(phoneErr) ? tv(phoneErr) : phoneErr) : undefined}
          />
        </div>
      </Card>
      <div>
        <Button type="submit" busy={m.isPending}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

export function AccountNotifications() {
  const t = useTranslations("account.notifications");
  const c = useContainer();
  const q = useApiQuery(["prefs"], () => c.account.notificationPreferences());
  return (
    <>
      <PageHeader title={t("title")} />
      <div className="ce-stack">
        <WebPushToggle />
        <AsyncContent query={q}>{(p) => <PrefsForm initial={p} />}</AsyncContent>
      </div>
    </>
  );
}
