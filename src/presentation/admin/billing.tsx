"use client";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { billingAlert, CANCEL_REASON_MAX, canCancel, canPayCurrentPlan } from "@/domain/billing/recovery";
import { type SubscriptionDetail } from "@/domain/billing/types";
import { type Plan } from "@/domain/catalog/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, DefinitionList, PageHeader } from "@/presentation/design-system/components";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { formatDate, humanize, money, statusTone } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { Link } from "@/presentation/i18n/navigation";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

type Cycle = "MONTHLY" | "YEARLY";
type Method = "mobile_money" | "card";

/** Untyped quote body (contract gap): show the amount lines the backend sends, nothing computed here. */
function QuoteLines({ quote, locale }: { quote: Record<string, unknown>; locale: string }) {
  const currency = typeof quote.currency === "string" ? quote.currency : "";
  const rows = Object.entries(quote).filter(([k, v]) => k !== "currency" && (typeof v === "string" || typeof v === "number"));
  return (
    <DefinitionList
      items={rows.map(([k, v]) => [humanize(k), /^\d+(\.\d+)?$/.test(String(v)) && currency && /total|amount|subtotal|discount|tax|price/i.test(k) ? money({ amount: String(v), currency }, locale) : String(v)] as const)}
    />
  );
}

/** Server state of the subscription and what the admin can do about it (failed payment, read-only, reactivation). */
function BillingAlertBanner({ sub, onPay }: { sub: SubscriptionDetail; onPay: () => void }) {
  const t = useTranslations("admin.billing");
  const locale = useLocale();
  const w = useWorkspace();
  const a = billingAlert(sub);
  if (!a) return null;
  return (
    <Alert tone={a.tone} role={a.tone === "info" ? "status" : "alert"}>
      <p style={{ margin: 0 }}>{t(`alert_${a.kind}`, { date: a.until ? formatDate(a.until, locale) : "none" })}</p>
      {a.action && (
        <div className="ce-row" style={{ marginTop: 8 }}>
          {a.action === "contact" ? (
            <Link className="ce-button ce-button--secondary ce-button--small" href={{ pathname: "/account/support/new", query: { organization: w.orgId } }}>
              {t("contact")}
            </Link>
          ) : (
            <Button size="small" variant="accent" onClick={onPay}>
              {a.action === "pay" ? t("payNow") : t("reactivate")}
            </Button>
          )}
        </div>
      )}
    </Alert>
  );
}

/** Cancellation as the contract offers it: a reason, an explicit confirmation; the server applies the terms. */
function CancelSubscription({ onDone }: { onDone: (s: SubscriptionDetail) => void }) {
  const t = useTranslations("admin.billing");
  const c = useContainer();
  const w = useWorkspace();
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const cancel = useApiMutation(() => c.billing.cancel(w.orgId, reason, confirmed), [["admin", w.orgId, "subscription"], ["workspace"]], (s) => {
    setReason("");
    setConfirmed(false);
    onDone(s);
  });
  const f = useFieldErrors(cancel.lastError);
  return (
    <form
      className="ce-stack"
      noValidate
      aria-label={t("cancelTitle")}
      onSubmit={(e) => {
        e.preventDefault();
        cancel.mutate(undefined);
      }}
    >
      <p className="ce-muted ce-small">{t("cancelIntro")}</p>
      <TextAreaField label={t("cancelReason")} hint={t("cancelReasonHint")} rows={3} maxLength={CANCEL_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} error={f.reason ? (reason.trim().length > CANCEL_REASON_MAX ? t("cancelReasonTooLong") : t("cancelReasonRequired")) : undefined} />
      <CheckboxField label={t("cancelConfirm")} checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} error={f.confirm ? t("cancelConfirmRequired") : undefined} />
      <div>
        <Button type="submit" variant="danger" busy={cancel.isPending}>
          {t("cancelSubmit")}
        </Button>
      </div>
      <MutationError error={cancel.lastError} inlineFields={["reason", "confirm"]} orgId={w.orgId} canManageBilling />
    </form>
  );
}

/** Subscription, plan change through the hosted checkout, scheduled downgrades, invoices (M8-07). */
export function AdminBilling() {
  const t = useTranslations("admin.billing");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const subKey = ["admin", w.orgId, "subscription"];
  const sub = useApiQuery(subKey, () => c.billing.subscription(w.orgId));
  const plans = useApiQuery(["plans"], () => c.catalog.plans(), { staleTime: 600_000 });
  const invoices = usePaged(["admin", w.orgId, "invoices"], (p) => c.billing.invoices(w.orgId, p));
  const [plan, setPlan] = useState("");
  const [cycle, setCycle] = useState<Cycle>("MONTHLY");
  const [method, setMethod] = useState<Method>("mobile_money");
  const [phone, setPhone] = useState("");
  const [quote, setQuote] = useState<Record<string, unknown> | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const getQuote = useApiMutation((v: { plan: string; cycle: Cycle }) => c.billing.quote(w.orgId, v.plan, v.cycle), [], setQuote);
  const checkout = useApiMutation(
    () =>
      c.billing.checkout(w.orgId, {
        planCode: plan,
        billingCycle: cycle,
        method,
        phone: method === "mobile_money" ? phone : undefined,
        countryCode: "CM",
        returnUrl: `${window.location.origin}/${locale}/admin/${w.orgId}/billing?checkout=return`,
      }),
    [],
    (r) => {
      setNotice(t("redirecting"));
      window.location.assign(r.checkoutUrl);
    },
  );
  const downgrade = useApiMutation(() => c.billing.scheduleDowngrade(w.orgId, plan, cycle), [subKey], () => setNotice(t("downgradeScheduled")));
  const cancelDowngrade = useApiMutation(() => c.billing.cancelDowngrade(w.orgId), [subKey], () => setNotice(t("downgradeCancelled")));
  const fields = useFieldErrors(checkout.lastError ?? downgrade.lastError);
  const current = sub.data;
  const planList: Plan[] = plans.data ?? [];
  const currentRank = planList.find((p) => p.code === current?.planCode)?.tierRank ?? -1;
  const target = planList.find((p) => p.code === plan);
  const isDowngrade = !!target && target.tierRank < currentRank;
  const returned = useSearchParams().get("checkout") === "return";
  const recovering = canPayCurrentPlan(current ?? null);
  const payCurrent = () => {
    if (!current) return;
    setPlan(current.planCode);
    setCycle(current.billingCycle);
    setQuote(null);
    document.getElementById("billing-change")?.scrollIntoView?.({ block: "start" });
  };
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {returned && (
        <Alert tone="warning" role="status">
          {t("returned")}
        </Alert>
      )}
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      {current && <BillingAlertBanner sub={current} onPay={payCurrent} />}
      <div className="ce-grid ce-grid--wide">
        <Card title={t("current")}>
          <AsyncContent query={sub} orgId={w.orgId} canManageBilling>
            {(s) =>
              s ? (
                <>
                  <DefinitionList
                    items={[
                      [t("plan"), s.planName],
                      [t("status"), <Badge key="st" tone={statusTone(s.status)}>{humanize(s.status)}</Badge>],
                      [t("cycle"), s.billingCycle === "YEARLY" ? t("yearly") : t("monthly")],
                      [t("periodEnd"), formatDate(s.currentPeriodEnd, locale)],
                      ...(s.cancelledAt ? [[t("cancelledOn", { date: formatDate(s.cancelledAt, locale) }), s.cancellationReason || "—"] as const] : []),
                    ]}
                  />
                  {s.scheduledPlanCode && (
                    <Alert tone="warning" title={t("scheduled", { plan: planList.find((p) => p.code === s.scheduledPlanCode)?.name ?? s.scheduledPlanCode })}>
                      <Button size="small" variant="secondary" busy={cancelDowngrade.isPending} onClick={() => cancelDowngrade.mutate(undefined)}>
                        {t("cancelScheduled")}
                      </Button>
                    </Alert>
                  )}
                </>
              ) : (
                <p>{t("none")}</p>
              )
            }
          </AsyncContent>
        </Card>
        <Card title={t("change")} id="billing-change">
          <form
            className="ce-stack"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setNotice(null);
              if (isDowngrade) downgrade.mutate(undefined);
              else checkout.mutate(undefined);
            }}
          >
            <SelectField
              label={t("planLabel")}
              value={plan}
              onChange={(e) => {
                setPlan(e.target.value);
                setQuote(null);
              }}
              options={[
                { value: "", label: t("choosePlan") },
                ...planList.filter((p) => recovering || p.code !== current?.planCode).map((p) => ({ value: p.code, label: p.code === current?.planCode ? t("currentPlanOption", { plan: p.name }) : p.name })),
              ]}
              error={fields.plan_code}
            />
            <SelectField
              label={t("cycleLabel")}
              value={cycle}
              onChange={(e) => {
                setCycle(e.target.value as Cycle);
                setQuote(null);
              }}
              options={[
                { value: "MONTHLY", label: t("monthly") },
                { value: "YEARLY", label: t("yearly") },
              ]}
            />
            {!isDowngrade && (
              <>
                <SelectField
                  label={t("method")}
                  value={method}
                  onChange={(e) => setMethod(e.target.value as Method)}
                  options={[
                    { value: "mobile_money", label: t("mobile") },
                    { value: "card", label: t("card") },
                  ]}
                />
                {method === "mobile_money" && <TextField label={t("phone")} hint={t("phoneHint")} type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={fields.phone} />}
              </>
            )}
            <div className="ce-row">
              <Button variant="secondary" disabled={!plan} busy={getQuote.isPending} onClick={() => getQuote.mutate({ plan, cycle })}>
                {t("quote")}
              </Button>
              <Button type="submit" variant={isDowngrade ? "primary" : "accent"} disabled={!plan} busy={checkout.isPending || downgrade.isPending}>
                {isDowngrade ? t("downgrade") : t("pay")}
              </Button>
            </div>
            {isDowngrade && <p className="ce-muted ce-small">{t("downgradeNote")}</p>}
            {!isDowngrade && <p className="ce-muted ce-small">{t("providerNote")}</p>}
            {quote && (
              <section aria-label={t("quoteTitle")}>
                <h3>{t("quoteTitle")}</h3>
                <QuoteLines quote={quote} locale={locale} />
              </section>
            )}
            <MutationError error={getQuote.lastError ?? checkout.lastError ?? downgrade.lastError ?? cancelDowngrade.lastError} inlineFields={["plan_code", "phone"]} orgId={w.orgId} canManageBilling />
          </form>
        </Card>
      </div>
      {canCancel(current ?? null) && (
        <Card title={t("cancelTitle")} style={{ marginTop: 16 }}>
          <CancelSubscription onDone={(s) => setNotice(t("cancelled", { status: humanize(s.status) }))} />
        </Card>
      )}
      <h2 style={{ marginTop: 24 }}>{t("invoices")}</h2>
      <PagedTable
        caption={t("invoiceCaption")}
        paged={invoices}
        rowKey={(i) => i.id}
        orgId={w.orgId}
        columns={[
          { key: "number", header: t("number"), cell: (i) => i.number },
          { key: "plan", header: t("plan"), cell: (i) => i.planName },
          { key: "period", header: t("period"), cell: (i) => `${formatDate(i.periodStart, locale)} – ${formatDate(i.periodEnd, locale)}` },
          { key: "amount", header: t("amount"), numeric: true, cell: (i) => money(i.total, locale) },
          { key: "due", header: t("due"), cell: (i) => formatDate(i.dueDate, locale) },
          { key: "status", header: t("status"), cell: (i) => <Badge tone={statusTone(i.status)}>{humanize(i.status)}</Badge> },
        ]}
      />
    </>
  );
}
