"use client";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { canPublishRelease, canRevokeRelease } from "@/domain/platform/rules";
import { type Release, type ReleaseInput } from "@/domain/platform/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { ConfirmDialog, Dialog } from "@/presentation/design-system/dialog";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { formatDate, formatDateTime } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";

function Notice({ text }: { text: string | null }) {
  return text ? (
    <Alert tone="success" role="status">
      {text}
    </Alert>
  ) : null;
}

const mb = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} Mo`;

/** Signed desktop release manifests (release manager): create, publish, revoke. */
export function PlatformReleases() {
  const t = useTranslations("platform.releases");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const key = ["platform", "releases"];
  const paged = usePaged(key, (n) => c.platform.releases(n));
  const empty = { version: "", platform: "windows", channel: "stable", downloadUrl: "", sha256: "", sizeBytes: "", minSupportedVersion: "", changelogFr: "", changelogEn: "" };
  const [form, setForm] = useState(empty);
  const [notice, setNotice] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<Release | null>(null);
  const create = useApiMutation(
    () => c.platform.createRelease({ ...form, sizeBytes: Number(form.sizeBytes), platform: form.platform as ReleaseInput["platform"], channel: form.channel as ReleaseInput["channel"] }),
    [key],
    (r) => {
      setForm(empty);
      setNotice(t("created", { version: r.version }));
    },
  );
  const publish = useApiMutation((id: string) => c.platform.publishRelease(id), [key, ["releases"]], (r) => setNotice(t("publishedOk", { version: r.version })));
  const revoke = useApiMutation((id: string) => c.platform.revokeRelease(id), [key, ["releases"]], (r) => {
    setRevoking(null);
    setNotice(t("revokedOk", { version: r.version }));
  });
  const fields = useFieldErrors(create.lastError);
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const state = (r: Release) => (r.revokedAt ? <Badge tone="danger">{t("revoked")}</Badge> : r.publishedAt ? <Badge tone="success">{t("published")}</Badge> : <Badge tone="warning">{t("draft")}</Badge>);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Notice text={notice} />
      <MutationError error={publish.lastError ?? revoke.lastError} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(r) => r.id}
        columns={[
          { key: "version", header: t("version"), cell: (r) => r.version },
          { key: "platform", header: t("platform"), cell: (r) => (r.platform === "windows" ? "Windows" : "Linux") },
          { key: "channel", header: t("channel"), cell: (r) => t(`channel_${r.channel}`) },
          { key: "size", header: t("size"), numeric: true, cell: (r) => mb(r.sizeBytes) },
          { key: "signed", header: t("signature"), cell: (r) => (r.signed ? t("signed") : t("unsigned")) },
          { key: "state", header: t("state"), cell: state },
          { key: "date", header: t("date"), cell: (r) => formatDateTime(r.publishedAt ?? r.createdAt, locale) },
          {
            key: "actions",
            header: t("actions"),
            cell: (r) => (
              <div className="ce-row" style={{ gap: 8 }}>
                {canPublishRelease(r) && (
                  <Button size="small" busy={publish.isPending && publish.variables === r.id} onClick={() => publish.mutate(r.id)} aria-label={t("publishFor", { version: r.version, platform: r.platform })}>
                    {t("publish")}
                  </Button>
                )}
                {canRevokeRelease(r) && (
                  <Button size="small" variant="secondary" onClick={() => setRevoking(r)} aria-label={t("revokeFor", { version: r.version, platform: r.platform })}>
                    {t("revoke")}
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />
      <Card title={t("create")} style={{ marginTop: 16 }}>
        <form
          className="ce-grid ce-grid--wide"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setNotice(null);
            create.mutate(undefined);
          }}
        >
          <TextField label={t("version")} value={form.version} onChange={set("version")} error={fields.version} placeholder="1.5.0" />
          <SelectField label={t("platform")} value={form.platform} onChange={set("platform")} options={[{ value: "windows", label: "Windows" }, { value: "linux", label: "Linux" }]} />
          <SelectField label={t("channel")} value={form.channel} onChange={set("channel")} options={[{ value: "stable", label: t("channel_stable") }, { value: "beta", label: t("channel_beta") }]} />
          <TextField label={t("downloadUrl")} type="url" value={form.downloadUrl} onChange={set("downloadUrl")} error={fields.download_url} />
          <TextField label={t("sha256")} value={form.sha256} onChange={set("sha256")} error={fields.sha256} spellCheck={false} />
          <TextField label={t("sizeBytes")} inputMode="numeric" value={form.sizeBytes} onChange={set("sizeBytes")} error={fields.size_bytes} />
          <TextField label={t("minVersion")} value={form.minSupportedVersion} onChange={set("minSupportedVersion")} error={fields.min_supported_version} />
          <TextAreaField label={t("changelogFr")} rows={3} value={form.changelogFr} onChange={set("changelogFr")} />
          <TextAreaField label={t("changelogEn")} rows={3} value={form.changelogEn} onChange={set("changelogEn")} />
          <div>
            <Button type="submit" busy={create.isPending}>
              {t("submit")}
            </Button>
            <p className="ce-muted ce-small">{t("signNote")}</p>
          </div>
        </form>
        <MutationError error={create.lastError} inlineFields={["version", "download_url", "sha256", "size_bytes", "min_supported_version"]} />
      </Card>
      <ConfirmDialog
        open={!!revoking}
        title={t("revokeTitle", { version: revoking?.version ?? "" })}
        message={t("revokeBody")}
        confirmLabel={t("revoke")}
        cancelLabel={tc("cancel")}
        danger
        busy={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking.id)}
        onCancel={() => setRevoking(null)}
      />
    </>
  );
}

/** Feature availability (platform kill switch per catalog feature, WE §8). */
export function PlatformFeatures() {
  const t = useTranslations("platform.features");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const catalog = useApiQuery(["feature-catalog"], () => c.catalog.features(), { staleTime: 3_600_000 });
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null);
  const [form, setForm] = useState({ unavailable: true, noteFr: "", noteEn: "" });
  const [notice, setNotice] = useState<string | null>(null);
  const save = useApiMutation(() => c.platform.setFeatureAvailability(target!.id, { temporarilyUnavailable: form.unavailable, noteFr: form.noteFr, noteEn: form.noteEn }), [["workspace"]], () => {
    setNotice(t("saved", { id: target!.id }));
    setTarget(null);
  });
  const fields = useFieldErrors(save.lastError);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (catalog.data ?? []).filter((f) => !q || `${f.featureId} ${f.nameFr} ${f.nameEn}`.toLowerCase().includes(q)).slice(0, 50);
  }, [catalog.data, search]);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Notice text={notice} />
      <TextField label={t("search")} type="search" value={search} onChange={(e) => setSearch(e.target.value)} hint={t("searchHint")} />
      <AsyncContent query={catalog}>
        {() => (
          <DataTable
            caption={t("caption")}
            rows={rows}
            rowKey={(f) => f.featureId}
            columns={[
              { key: "id", header: t("feature"), cell: (f) => <code>{f.featureId}</code> },
              { key: "name", header: t("name"), cell: (f) => (locale === "en" ? f.nameEn : f.nameFr) },
              {
                key: "actions",
                header: t("actions"),
                cell: (f) => (
                  <Button size="small" variant="secondary" onClick={() => { setForm({ unavailable: true, noteFr: "", noteEn: "" }); setTarget({ id: f.featureId, name: locale === "en" ? f.nameEn : f.nameFr }); }} aria-label={t("changeFor", { id: f.featureId })}>
                    {t("change")}
                  </Button>
                ),
              },
            ]}
          />
        )}
      </AsyncContent>
      <Dialog
        open={!!target}
        title={t("dialogTitle", { id: target?.id ?? "" })}
        onClose={() => setTarget(null)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              {tc("cancel")}
            </Button>
            <Button variant={form.unavailable ? "danger" : "primary"} busy={save.isPending} onClick={() => save.mutate(undefined)}>
              {t("apply")}
            </Button>
          </>
        }
      >
        <p>{target?.name}</p>
        <CheckboxField label={t("unavailable")} hint={t("unavailableHint")} checked={form.unavailable} onChange={(e) => setForm({ ...form, unavailable: e.target.checked })} />
        <TextAreaField label={t("noteFr")} rows={2} value={form.noteFr} onChange={(e) => setForm({ ...form, noteFr: e.target.value })} error={fields.note_fr} />
        <TextAreaField label={t("noteEn")} rows={2} value={form.noteEn} onChange={(e) => setForm({ ...form, noteEn: e.target.value })} />
        <MutationError error={save.lastError} inlineFields={["note_fr"]} />
      </Dialog>
    </>
  );
}

/** Per-organization entitlement overrides (grant a feature or change a limit, with a reason). */
export function PlatformOverrides() {
  const t = useTranslations("platform.overrides");
  const locale = useLocale();
  const c = useContainer();
  const key = ["platform", "overrides"];
  const paged = usePaged(key, (n) => c.platform.overrides(n));
  const orgs = useApiQuery(["platform", "orgs-all"], () => c.platform.organizations(1));
  const empty = { organizationId: "", featureId: "", metricKey: "", grant: true, limit: "", reason: "", expiresAt: "" };
  const [form, setForm] = useState(empty);
  const [notice, setNotice] = useState<string | null>(null);
  const create = useApiMutation(
    () =>
      c.platform.createOverride({
        organizationId: form.organizationId,
        featureId: form.featureId.trim() || undefined,
        metricKey: form.metricKey.trim() || undefined,
        grantAccess: form.featureId.trim() ? form.grant : undefined,
        limitOverride: form.limit.trim() ? Number(form.limit) : undefined,
        reason: form.reason,
        expiresAt: form.expiresAt ? `${form.expiresAt}T23:59:59Z` : undefined,
      }),
    [key],
    () => {
      setForm(empty);
      setNotice(t("created"));
    },
  );
  const remove = useApiMutation((id: string) => c.platform.deleteOverride(id), [key], () => setNotice(t("deleted")));
  const fields = useFieldErrors(create.lastError);
  const orgName = (id: string) => orgs.data?.items.find((o) => o.id === id)?.name ?? id;
  const set = (k: "organizationId" | "featureId" | "metricKey" | "limit" | "reason" | "expiresAt") => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Notice text={notice} />
      <MutationError error={remove.lastError} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(o) => o.id}
        empty={t("none")}
        columns={[
          { key: "org", header: t("organization"), cell: (o) => orgName(o.organizationId) },
          { key: "target", header: t("target"), cell: (o) => o.featureId || o.metricKey },
          { key: "value", header: t("value"), cell: (o) => (o.grantAccess === null ? (o.limitOverride ?? "—") : o.grantAccess ? t("granted") : t("denied")) },
          { key: "reason", header: t("reason"), cell: (o) => o.reason },
          { key: "expires", header: t("expires"), cell: (o) => formatDate(o.expiresAt, locale) },
          {
            key: "actions",
            header: t("actions"),
            cell: (o) => (
              <Button size="small" variant="secondary" onClick={() => remove.mutate(o.id)}>
                {t("delete")}
              </Button>
            ),
          },
        ]}
      />
      <Card title={t("create")} style={{ marginTop: 16 }}>
        <form
          className="ce-grid ce-grid--wide"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setNotice(null);
            create.mutate(undefined);
          }}
        >
          <SelectField
            label={t("organization")}
            value={form.organizationId}
            onChange={set("organizationId")}
            error={fields.organization}
            options={[{ value: "", label: t("chooseOrg") }, ...(orgs.data?.items ?? []).map((o) => ({ value: o.id, label: o.name }))]}
          />
          <TextField label={t("feature")} value={form.featureId} onChange={set("featureId")} error={fields.feature_id} placeholder="M1-10" />
          <CheckboxField label={t("grant")} checked={form.grant} onChange={(e) => setForm({ ...form, grant: e.target.checked })} />
          <TextField label={t("metric")} value={form.metricKey} onChange={set("metricKey")} placeholder="full_seats" />
          <TextField label={t("limit")} inputMode="numeric" value={form.limit} onChange={set("limit")} />
          <TextField label={t("expires")} type="date" value={form.expiresAt} onChange={set("expiresAt")} />
          <TextAreaField label={t("reason")} rows={2} value={form.reason} onChange={set("reason")} error={fields.reason} />
          <div>
            <Button type="submit" busy={create.isPending}>
              {t("submit")}
            </Button>
          </div>
        </form>
        <MutationError error={create.lastError} inlineFields={["organization", "feature_id", "reason"]} />
      </Card>
    </>
  );
}

/** Remote revocation of a desktop installation by its identifier (support agent). */
export function PlatformDevices() {
  const t = useTranslations("platform.devices");
  const c = useContainer();
  const [id, setId] = useState("");
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const revoke = useApiMutation(() => c.platform.revokeDevice(id, reason), [], () => {
    setNotice(t("revoked", { id }));
    setId("");
    setReason("");
  });
  const fields = useFieldErrors(revoke.lastError);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Notice text={notice} />
      <Card>
        <form
          className="ce-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setNotice(null);
            revoke.mutate(undefined);
          }}
        >
          <TextField label={t("deviceId")} value={id} onChange={(e) => setId(e.target.value)} error={fields.device} spellCheck={false} />
          <TextAreaField label={t("reason")} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} error={fields.reason} />
          <MutationError error={revoke.lastError} inlineFields={["device", "reason"]} />
          <Button type="submit" variant="danger" busy={revoke.isPending}>
            {t("revoke")}
          </Button>
        </form>
      </Card>
      <p className="ce-muted ce-small">{t("gap")}</p>
    </>
  );
}
