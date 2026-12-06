"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { type DesktopDevice } from "@/domain/billing/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError } from "@/presentation/access/mutation-error";
import { Alert, Badge, Button, PageHeader } from "@/presentation/design-system/components";
import { Dialog } from "@/presentation/design-system/dialog";
import { TextAreaField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { formatDateTime } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

/** Desktop installations bound to the organization's licence (M8-01). Revocation is immediate. */
export function AdminDevices() {
  const t = useTranslations("admin.devices");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const key = ["admin", w.orgId, "devices"];
  const q = useApiQuery(key, () => c.billing.devices(w.orgId));
  const [target, setTarget] = useState<DesktopDevice | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const revoke = useApiMutation((d: DesktopDevice) => c.billing.revokeDevice(w.orgId, d.id, reason), [key], (d) => {
    setTarget(null);
    setReason("");
    setNotice(t("revokedOk", { label: d.label }));
  });
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <AsyncContent query={q} orgId={w.orgId}>
        {(rows) => (
          <DataTable
            caption={t("caption")}
            rows={rows}
            rowKey={(d) => d.id}
            empty={t("none")}
            columns={[
              { key: "label", header: t("label"), cell: (d) => d.label || d.id },
              { key: "user", header: t("user"), cell: (d) => d.userEmail },
              { key: "platform", header: t("platform"), cell: (d) => (d.platform === "windows" ? "Windows" : "Linux") },
              { key: "version", header: t("version"), cell: (d) => d.appVersion },
              { key: "seen", header: t("lastSeen"), cell: (d) => formatDateTime(d.lastSeenAt, locale) },
              { key: "state", header: t("state"), cell: (d) => <Badge tone={d.isActive ? "success" : "danger"}>{d.isActive ? t("active") : t("revoked")}</Badge> },
              {
                key: "actions",
                header: t("actions"),
                cell: (d) =>
                  d.isActive ? (
                    <Button size="small" variant="secondary" onClick={() => setTarget(d)} aria-label={t("revokeFor", { label: d.label })}>
                      {t("revoke")}
                    </Button>
                  ) : null,
              },
            ]}
          />
        )}
      </AsyncContent>
      <Dialog
        open={!!target}
        title={t("revokeTitle", { label: target?.label ?? "" })}
        onClose={() => setTarget(null)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              {tc("cancel")}
            </Button>
            <Button variant="danger" busy={revoke.isPending} onClick={() => target && revoke.mutate(target)}>
              {t("confirm")}
            </Button>
          </>
        }
      >
        <p>{t("revokeBody")}</p>
        <TextAreaField label={t("reason")} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
        <MutationError error={revoke.lastError} orgId={w.orgId} />
      </Dialog>
    </>
  );
}
