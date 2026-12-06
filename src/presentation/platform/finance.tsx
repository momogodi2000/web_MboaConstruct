"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { canSecondApprove, needsManualCompletion } from "@/domain/platform/rules";
import { type CouponKind, type Proforma, type Refund } from "@/domain/platform/types";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { Dialog } from "@/presentation/design-system/dialog";
import { SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { formatDate, formatDateTime, humanize, money, statusTone } from "@/presentation/format";
import { useApiMutation } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { usePlatform } from "./platform-context";

function Notice({ text }: { text: string | null }) {
  return text ? (
    <Alert tone="success" role="status">
      {text}
    </Alert>
  ) : null;
}

function SearchBar({ label, action, onSearch }: { label: string; action: string; onSearch: (q: string) => void }) {
  const [q, setQ] = useState("");
  return (
    <form
      role="search"
      className="ce-row"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(q.trim());
      }}
    >
      <TextField label={label} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      <Button type="submit" variant="secondary">
        {action}
      </Button>
    </form>
  );
}

/** Transaction monitoring across organizations (SA, finance manager). */
export function PlatformTransactions() {
  const t = useTranslations("platform.transactions");
  const locale = useLocale();
  const c = useContainer();
  const [search, setSearch] = useState("");
  const paged = usePaged(["platform", "transactions", search], (p) => c.platform.transactions(p, search));
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <SearchBar label={t("search")} action={t("searchAction")} onSearch={(q) => { paged.setPage(1); setSearch(q); }} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(x) => x.id}
        columns={[
          { key: "ref", header: t("reference"), cell: (x) => x.reference || x.id },
          { key: "org", header: t("organization"), cell: (x) => x.organizationName },
          { key: "amount", header: t("amount"), numeric: true, cell: (x) => money(x.amount, locale) },
          { key: "method", header: t("method"), cell: (x) => `${humanize(x.method)} · ${humanize(x.provider)}` },
          { key: "status", header: t("status"), cell: (x) => <Badge tone={statusTone(x.status)}>{humanize(x.status)}</Badge> },
          { key: "rec", header: t("reconciled"), cell: (x) => (x.isReconciled ? t("yes") : t("no")) },
          { key: "date", header: t("date"), cell: (x) => formatDateTime(x.initiatedAt, locale) },
          { key: "fail", header: t("failure"), cell: (x) => x.failureReason || "—" },
        ]}
      />
    </>
  );
}

/** Refunds: four-eyes second approval and manual completion (SA, finance manager). */
export function PlatformRefunds() {
  const t = useTranslations("platform.refunds");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const p = usePlatform();
  const key = ["platform", "refunds"];
  const paged = usePaged(key, (n) => c.platform.refunds(n));
  const [notice, setNotice] = useState<string | null>(null);
  const [completing, setCompleting] = useState<Refund | null>(null);
  const [providerRef, setProviderRef] = useState("");
  const approve = useApiMutation((id: string) => c.platform.secondApproveRefund(id), [key], () => setNotice(t("approved")));
  const complete = useApiMutation((r: Refund) => c.platform.completeRefund(r.id, providerRef), [key], () => {
    setCompleting(null);
    setProviderRef("");
    setNotice(t("completed"));
  });
  const fields = useFieldErrors(complete.lastError);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Notice text={notice} />
      <MutationError error={approve.lastError} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(r) => r.id}
        columns={[
          { key: "payment", header: t("payment"), cell: (r) => r.paymentId },
          { key: "amount", header: t("amount"), numeric: true, cell: (r) => money(r.amount, locale) },
          { key: "reason", header: t("reason"), cell: (r) => r.reason },
          { key: "status", header: t("status"), cell: (r) => <Badge tone={statusTone(r.status)}>{t(`status_${r.status}`)}</Badge> },
          { key: "created", header: t("created"), cell: (r) => formatDate(r.createdAt, locale) },
          {
            key: "actions",
            header: t("actions"),
            cell: (r) => (
              <div className="ce-row" style={{ gap: 8 }}>
                {canSecondApprove(r, p.userId) && (
                  <Button size="small" busy={approve.isPending && approve.variables === r.id} onClick={() => approve.mutate(r.id)} aria-label={t("approveFor", { id: r.paymentId })}>
                    {t("approve")}
                  </Button>
                )}
                {needsManualCompletion(r) && (
                  <Button size="small" variant="secondary" onClick={() => setCompleting(r)} aria-label={t("completeFor", { id: r.paymentId })}>
                    {t("complete")}
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />
      <p className="ce-muted ce-small">{t("fourEyes")}</p>
      <Dialog
        open={!!completing}
        title={t("completeTitle")}
        onClose={() => setCompleting(null)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setCompleting(null)}>
              {tc("cancel")}
            </Button>
            <Button busy={complete.isPending} onClick={() => completing && complete.mutate(completing)}>
              {t("complete")}
            </Button>
          </>
        }
      >
        <p>{completing?.reason}</p>
        <TextField label={t("providerRef")} value={providerRef} onChange={(e) => setProviderRef(e.target.value)} error={fields.provider_refund_id} />
        <MutationError error={complete.lastError} inlineFields={["provider_refund_id"]} />
      </Dialog>
    </>
  );
}

/** Pro-forma invoices paid by bank transfer: validate the received amount or reject. */
export function PlatformProformas() {
  const t = useTranslations("platform.proformas");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const key = ["platform", "proformas"];
  const paged = usePaged(key, (n) => c.platform.proformas(n));
  const [notice, setNotice] = useState<string | null>(null);
  const [target, setTarget] = useState<{ p: Proforma; mode: "validate" | "reject" } | null>(null);
  const [value, setValue] = useState("");
  const act = useApiMutation(
    (v: { p: Proforma; mode: "validate" | "reject" }) => (v.mode === "validate" ? c.platform.validateProforma(v.p.id, value) : c.platform.rejectProforma(v.p.id, value)),
    [key],
    (p) => {
      setTarget(null);
      setValue("");
      setNotice(p.status === "REJECTED" ? t("rejected") : t("validated"));
    },
  );
  const fields = useFieldErrors(act.lastError);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Notice text={notice} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(p) => p.id}
        columns={[
          { key: "number", header: t("number"), cell: (p) => p.number },
          { key: "billing", header: t("billingName"), cell: (p) => p.billingName },
          { key: "plan", header: t("plan"), cell: (p) => humanize(p.planCode.replace(/^PLAN_/, "")) },
          { key: "amount", header: t("amount"), numeric: true, cell: (p) => money(p.amount, locale) },
          { key: "status", header: t("status"), cell: (p) => <Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge> },
          { key: "valid", header: t("validUntil"), cell: (p) => formatDate(p.validUntil, locale) },
          {
            key: "actions",
            header: t("actions"),
            cell: (p) =>
              p.status === "PROOF_SUBMITTED" || p.status === "ISSUED" ? (
                <div className="ce-row" style={{ gap: 8 }}>
                  <Button size="small" onClick={() => setTarget({ p, mode: "validate" })} aria-label={t("validateFor", { number: p.number })}>
                    {t("validate")}
                  </Button>
                  <Button size="small" variant="secondary" onClick={() => setTarget({ p, mode: "reject" })} aria-label={t("rejectFor", { number: p.number })}>
                    {t("reject")}
                  </Button>
                </div>
              ) : null,
          },
        ]}
      />
      <Dialog
        open={!!target}
        title={target?.mode === "reject" ? t("rejectTitle", { number: target.p.number }) : t("validateTitle", { number: target?.p.number ?? "" })}
        onClose={() => setTarget(null)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              {tc("cancel")}
            </Button>
            <Button variant={target?.mode === "reject" ? "danger" : "primary"} busy={act.isPending} onClick={() => target && act.mutate(target)}>
              {target?.mode === "reject" ? t("reject") : t("validate")}
            </Button>
          </>
        }
      >
        {target?.mode === "reject" ? (
          <TextAreaField label={t("reason")} rows={3} value={value} onChange={(e) => setValue(e.target.value)} error={fields.reason} />
        ) : (
          <TextField label={t("amountReceived")} hint={t("amountHint", { amount: target ? money(target.p.amount, locale) : "" })} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} error={fields.amount_received} />
        )}
        <MutationError error={act.lastError} inlineFields={["reason", "amount_received"]} />
      </Dialog>
    </>
  );
}

const KINDS: readonly CouponKind[] = ["PROMO", "FOUNDING", "NONPROFIT", "REFERRAL", "PARTNER"];

/** Coupons (finance manager): create and switch on/off. */
export function PlatformCoupons() {
  const t = useTranslations("platform.coupons");
  const locale = useLocale();
  const c = useContainer();
  const key = ["platform", "coupons"];
  const paged = usePaged(key, (n) => c.platform.coupons(n));
  const empty = { code: "", kind: "PROMO" as CouponKind, description: "", percentOff: "", freeDays: "", durationMonths: "", maxRedemptions: "", validUntil: "" };
  const [form, setForm] = useState(empty);
  const [notice, setNotice] = useState<string | null>(null);
  const opt = (v: string) => (v.trim() === "" ? undefined : Number(v));
  const create = useApiMutation(
    () =>
      c.platform.createCoupon({
        code: form.code,
        kind: form.kind,
        description: form.description,
        percentOff: form.percentOff || undefined,
        freeDays: opt(form.freeDays),
        durationMonths: opt(form.durationMonths),
        maxRedemptions: opt(form.maxRedemptions),
        validUntil: form.validUntil ? `${form.validUntil}T23:59:59Z` : undefined,
      }),
    [key],
    (cp) => {
      setForm(empty);
      setNotice(t("created", { code: cp.code }));
    },
  );
  const toggle = useApiMutation((v: { id: string; active: boolean }) => c.platform.setCouponActive(v.id, v.active), [key]);
  const fields = useFieldErrors(create.lastError);
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Notice text={notice} />
      <MutationError error={toggle.lastError} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(x) => x.id}
        columns={[
          { key: "code", header: t("code"), cell: (x) => <code>{x.code}</code> },
          { key: "kind", header: t("kind"), cell: (x) => humanize(x.kind) },
          { key: "benefit", header: t("benefit"), cell: (x) => [x.percentOff ? `${Number(x.percentOff)} %` : null, x.freeDays ? t("days", { n: x.freeDays }) : null, x.durationMonths ? t("months", { n: x.durationMonths }) : null].filter(Boolean).join(" · ") },
          { key: "used", header: t("redeemed"), numeric: true, cell: (x) => `${x.redeemedCount}${x.maxRedemptions ? ` / ${x.maxRedemptions}` : ""}` },
          { key: "until", header: t("validUntil"), cell: (x) => formatDate(x.validUntil, locale) },
          { key: "state", header: t("state"), cell: (x) => <Badge tone={x.isActive ? "success" : "neutral"}>{x.isActive ? t("active") : t("inactive")}</Badge> },
          {
            key: "actions",
            header: t("actions"),
            cell: (x) => (
              <Button size="small" variant="secondary" onClick={() => toggle.mutate({ id: x.id, active: !x.isActive })} aria-label={`${x.isActive ? t("deactivate") : t("activate")} ${x.code}`}>
                {x.isActive ? t("deactivate") : t("activate")}
              </Button>
            ),
          },
        ]}
      />
      <Card title={t("create")} style={{ marginTop: 16 }}>
        <form
          className="ce-grid"
          noValidate
          style={{ alignItems: "end" }}
          onSubmit={(e) => {
            e.preventDefault();
            setNotice(null);
            create.mutate(undefined);
          }}
        >
          <TextField label={t("code")} value={form.code} onChange={set("code")} error={fields.code} hint={t("codeHint")} />
          <SelectField label={t("kind")} value={form.kind} onChange={set("kind")} options={KINDS.map((k) => ({ value: k, label: humanize(k) }))} />
          <TextField label={t("percent")} inputMode="decimal" value={form.percentOff} onChange={set("percentOff")} error={fields.percent_off} />
          <TextField label={t("freeDays")} inputMode="numeric" value={form.freeDays} onChange={set("freeDays")} error={fields.free_days} />
          <TextField label={t("durationMonths")} inputMode="numeric" value={form.durationMonths} onChange={set("durationMonths")} />
          <TextField label={t("maxRedemptions")} inputMode="numeric" value={form.maxRedemptions} onChange={set("maxRedemptions")} error={fields.max_redemptions} />
          <TextField label={t("validUntil")} type="date" value={form.validUntil} onChange={set("validUntil")} />
          <TextField label={t("description")} value={form.description} onChange={set("description")} />
          <div>
            <Button type="submit" busy={create.isPending}>
              {t("submit")}
            </Button>
          </div>
        </form>
        <MutationError error={create.lastError} inlineFields={["code", "percent_off", "free_days", "max_redemptions"]} />
      </Card>
    </>
  );
}

/** Payment kill switches (provider / method / country), distinct from feature availability. */
export function PlatformPaymentSwitches() {
  const t = useTranslations("platform.paymentSwitches");
  const locale = useLocale();
  const c = useContainer();
  const key = ["platform", "switches"];
  const paged = usePaged(key, (n) => c.platform.killSwitches(n));
  const empty = { provider: "", method: "", country: "", reason: "", expiresAt: "" };
  const [form, setForm] = useState(empty);
  const [notice, setNotice] = useState<string | null>(null);
  const create = useApiMutation(() => c.platform.createKillSwitch({ ...form, expiresAt: form.expiresAt ? `${form.expiresAt}T23:59:59Z` : undefined }), [key], () => {
    setForm(empty);
    setNotice(t("created"));
  });
  const toggle = useApiMutation((v: { id: string; active: boolean }) => c.platform.setKillSwitchActive(v.id, v.active), [key]);
  const fields = useFieldErrors(create.lastError);
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Notice text={notice} />
      <MutationError error={toggle.lastError} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(x) => x.id}
        columns={[
          { key: "scope", header: t("scope"), cell: (x) => [x.provider, x.method, x.country].filter(Boolean).map(humanize).join(" · ") || "—" },
          { key: "reason", header: t("reason"), cell: (x) => x.reason },
          { key: "expires", header: t("expires"), cell: (x) => formatDate(x.expiresAt, locale) },
          { key: "state", header: t("state"), cell: (x) => <Badge tone={x.isActive ? "danger" : "neutral"}>{x.isActive ? t("blocking") : t("off")}</Badge> },
          {
            key: "actions",
            header: t("actions"),
            cell: (x) => (
              <Button size="small" variant="secondary" onClick={() => toggle.mutate({ id: x.id, active: !x.isActive })}>
                {x.isActive ? t("disable") : t("enable")}
              </Button>
            ),
          },
        ]}
      />
      <Card title={t("create")} style={{ marginTop: 16 }}>
        <form
          className="ce-grid"
          noValidate
          style={{ alignItems: "end" }}
          onSubmit={(e) => {
            e.preventDefault();
            setNotice(null);
            create.mutate(undefined);
          }}
        >
          <TextField label={t("provider")} value={form.provider} onChange={set("provider")} error={fields.provider} placeholder="CAMPAY" />
          <TextField label={t("method")} value={form.method} onChange={set("method")} placeholder="MOBILE_MONEY" />
          <TextField label={t("country")} value={form.country} onChange={set("country")} placeholder="CM" maxLength={2} />
          <TextField label={t("expires")} type="date" value={form.expiresAt} onChange={set("expiresAt")} />
          <TextAreaField label={t("reason")} rows={2} value={form.reason} onChange={set("reason")} error={fields.reason} />
          <div>
            <Button type="submit" variant="danger" busy={create.isPending}>
              {t("submit")}
            </Button>
          </div>
        </form>
        <MutationError error={create.lastError} inlineFields={["provider", "reason"]} />
      </Card>
    </>
  );
}
