"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { canMarket, exposure, LEAD_STAGES, METRICS_PERIODS, nextStages, RELEASE_STAGES } from "@/domain/saas/rules";
import { type FeatureFlag, type FlagChange, type Lead, type LeadInput, type LeadStage, type MetricLine, type MetricsPeriod, type ReleaseStage } from "@/domain/saas/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, KpiCard, PageHeader } from "@/presentation/design-system/components";
import { Dialog } from "@/presentation/design-system/dialog";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { formatDateTime, money } from "@/presentation/format";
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

const stageTone = (s: LeadStage) => (s === "WON" ? "success" : s === "LOST" ? "neutral" : s === "NEW" ? "info" : "warning");

const emptyLead: LeadInput = { company: "", contactName: "", email: "", phone: "", country: "CM", source: "", marketingConsent: false, notes: "" };

function LeadForm({ onDone }: { onDone: (l: Lead) => void }) {
  const t = useTranslations("platform.crm");
  const c = useContainer();
  const [form, setForm] = useState<LeadInput>(emptyLead);
  const create = useApiMutation(() => c.saas.createLead(form), [["platform", "crm"]], (l) => {
    setForm(emptyLead);
    onDone(l);
  });
  const f = useFieldErrors(create.lastError);
  const set = (k: keyof LeadInput) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  return (
    <form
      className="ce-grid ce-grid--wide"
      noValidate
      aria-label={t("create")}
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate(undefined);
      }}
    >
      <TextField label={t("company")} required value={form.company} onChange={set("company")} error={f.company ? t("companyRequired") : undefined} />
      <TextField label={t("contactName")} required value={form.contactName} onChange={set("contactName")} error={f.contact_name ? t("contactRequired") : undefined} />
      <TextField label={t("email")} type="email" autoComplete="off" value={form.email} onChange={set("email")} error={f.email ? t("emailInvalid") : undefined} />
      <TextField label={t("phone")} type="tel" autoComplete="off" value={form.phone} onChange={set("phone")} error={f.phone ? t("phoneInvalid") : undefined} />
      <TextField label={t("country")} hint={t("countryHint")} maxLength={2} value={form.country} onChange={set("country")} error={f.country ? t("countryInvalid") : undefined} />
      <TextField label={t("source")} hint={t("sourceHint")} required value={form.source} onChange={set("source")} error={f.source ? t("sourceRequired") : undefined} />
      <TextAreaField label={t("notes")} rows={3} maxLength={2000} value={form.notes} onChange={set("notes")} />
      <CheckboxField label={t("consent")} hint={t("consentHint")} checked={form.marketingConsent} onChange={(e) => setForm({ ...form, marketingConsent: e.target.checked })} />
      <div>
        <Button type="submit" busy={create.isPending}>
          {t("submit")}
        </Button>
      </div>
      <MutationError error={create.lastError} inlineFields={["company", "contact_name", "email", "phone", "country", "source"]} />
    </form>
  );
}

function LeadActions({ lead, onMoved }: { lead: Lead; onMoved: (l: Lead) => void }) {
  const t = useTranslations("platform.crm");
  const c = useContainer();
  const [note, setNote] = useState("");
  const move = useApiMutation((to: LeadStage) => c.saas.moveLead(lead, to, note), [["platform", "crm"]], (l) => {
    setNote("");
    onMoved(l);
  });
  const f = useFieldErrors(move.lastError);
  const next = nextStages(lead);
  if (!next.length) return <span className="ce-muted ce-small">—</span>;
  return (
    <div className="ce-stack" style={{ gap: 6 }}>
      <TextField label={t("noteFor", { company: lead.company })} value={note} onChange={(e) => setNote(e.target.value)} error={f.note ? t("noteRequired") : undefined} />
      <div className="ce-row" style={{ gap: 4, flexWrap: "wrap" }}>
        {next.map((s) => (
          <Button key={s} size="small" variant={s === "LOST" ? "danger" : "secondary"} busy={move.isPending && move.variables === s} onClick={() => move.mutate(s)} aria-label={t("moveFor", { stage: t(`stage_${s}`), company: lead.company })}>
            {t(`stage_${s}`)}
          </Button>
        ))}
      </div>
      <MutationError error={move.lastError} inlineFields={["note"]} />
    </div>
  );
}

/** CRM for the SALES sub-role: prospects and their stage; marketing contact only with recorded consent. */
export function PlatformCrm() {
  const t = useTranslations("platform.crm");
  const locale = useLocale();
  const c = useContainer();
  const [stage, setStage] = useState<LeadStage | "">("");
  const [search, setSearch] = useState("");
  const paged = usePaged(["platform", "crm", stage, search], (p) => c.saas.leads(p, stage || undefined, search));
  const [notice, setNotice] = useState<string | null>(null);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Notice text={notice} />
      <div className="ce-row" style={{ gap: 12, alignItems: "flex-end" }}>
        <SelectField label={t("stage")} value={stage} onChange={(e) => setStage(e.target.value as LeadStage | "")} options={[{ value: "", label: t("allStages") }, ...LEAD_STAGES.map((s) => ({ value: s, label: t(`stage_${s}`) }))]} />
        <TextField label={t("search")} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(l) => l.id}
        empty={t("none")}
        columns={[
          {
            key: "company",
            header: t("company"),
            cell: (l) => (
              <>
                <span>{l.company}</span>
                <br />
                <span className="ce-small ce-muted">
                  {l.contactName} · {l.country} · {l.source}
                </span>
              </>
            ),
          },
          { key: "stage", header: t("stage"), cell: (l) => <Badge tone={stageTone(l.stage)}>{t(`stage_${l.stage}`)}</Badge> },
          { key: "consent", header: t("consentShort"), cell: (l) => (canMarket(l) ? <Badge tone="success">{t("consentYes")}</Badge> : <Badge tone="neutral">{t("consentNo")}</Badge>) },
          { key: "updated", header: t("updated"), cell: (l) => formatDateTime(l.updatedAt, locale) },
          { key: "act", header: t("actions"), cell: (l) => <LeadActions lead={l} onMoved={(x) => setNotice(t("moved", { company: x.company, stage: t(`stage_${x.stage}`) }))} /> },
        ]}
      />
      <Card title={t("create")} style={{ marginTop: 16 }}>
        <p className="ce-muted ce-small">{t("privacy")}</p>
        <LeadForm onDone={(l) => setNotice(t("created", { company: l.company }))} />
      </Card>
    </>
  );
}

function Lines({ caption, lines, locale }: { caption: string; lines: readonly MetricLine[]; locale: string }) {
  const t = useTranslations("platform.metrics");
  return (
    <DataTable
      caption={caption}
      scrollLabel={caption}
      rows={lines}
      rowKey={(l) => l.key}
      empty={t("none")}
      columns={[
        { key: "label", header: t("segment"), cell: (l) => l.label },
        { key: "subs", header: t("subscriptions"), numeric: true, cell: (l) => l.subscriptions.toLocaleString(locale) },
        { key: "mrr", header: t("mrr"), numeric: true, cell: (l) => money(l.mrr, locale) },
      ]}
    />
  );
}

/** Platform financial metrics, as the server computes them (no figure is recomputed here). */
export function PlatformMetrics() {
  const t = useTranslations("platform.metrics");
  const locale = useLocale();
  const c = useContainer();
  const [period, setPeriod] = useState<MetricsPeriod>("30d");
  const metrics = useApiQuery(["platform", "metrics", period], () => c.saas.metrics(period));
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <SelectField label={t("period")} value={period} onChange={(e) => setPeriod(e.target.value as MetricsPeriod)} options={METRICS_PERIODS.map((p) => ({ value: p, label: t(`period_${p}`) }))} style={{ maxWidth: 240 }} />
      <AsyncContent query={metrics}>
        {(m) => (
          <>
            <p className="ce-muted ce-small">{t("asOf", { date: formatDateTime(m.asOf, locale), currency: m.currency })}</p>
            <div className="ce-grid" style={{ marginBottom: 16 }}>
              <KpiCard label={t("mrr")} value={money(m.mrr, locale)} />
              <KpiCard label={t("arr")} value={money(m.arr, locale)} />
              <KpiCard label={t("active")} value={m.activeSubscriptions.toLocaleString(locale)} hint={t("trialing", { n: m.trialing })} />
              <KpiCard label={t("churn")} value={m.churnRate === null ? "—" : `${m.churnRate} %`} />
              <KpiCard label={t("arpa")} value={money(m.arpa, locale)} />
              <KpiCard label={t("collected")} value={money(m.collected, locale)} />
              <KpiCard label={t("pastDue")} value={m.pastDue.toLocaleString(locale)} hint={t("failed", { n: m.failedPayments })} />
            </div>
            <div className="ce-grid ce-grid--wide">
              <Card title={t("byPlan")}>
                <Lines caption={t("byPlan")} lines={m.byPlan} locale={locale} />
              </Card>
              <Card title={t("byCountry")}>
                <Lines caption={t("byCountry")} lines={m.byCountry} locale={locale} />
              </Card>
            </div>
          </>
        )}
      </AsyncContent>
    </>
  );
}

const stageBadge = (s: ReleaseStage) => (s === "GENERAL" ? "success" : s === "KILLED" ? "danger" : s === "INTERNAL" ? "neutral" : "warning");

function FlagDialog({ flag, onClose, onSaved }: { flag: FeatureFlag; onClose: () => void; onSaved: (f: FeatureFlag) => void }) {
  const t = useTranslations("platform.flags");
  const c = useContainer();
  const [form, setForm] = useState<FlagChange>({ stage: flag.stage, rolloutPercent: flag.rolloutPercent?.toString() ?? "", organizationIds: flag.organizations.map((o) => o.id), reason: "" });
  const [orgs, setOrgs] = useState(flag.organizations.map((o) => o.id).join("\n"));
  const save = useApiMutation(() => c.saas.changeFlag(flag, { ...form, organizationIds: orgs.split(/[\s,;]+/).filter(Boolean) }), [["platform", "flags"]], onSaved);
  const f = useFieldErrors(save.lastError);
  return (
    <Dialog
      open
      title={t("dialogTitle", { key: flag.key })}
      onClose={onClose}
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("close")}
          </Button>
          <Button variant={form.stage === "KILLED" ? "danger" : "primary"} busy={save.isPending} onClick={() => save.mutate(undefined)}>
            {t("save")}
          </Button>
        </>
      }
    >
      <form
        className="ce-stack"
        noValidate
        aria-label={t("dialogTitle", { key: flag.key })}
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined);
        }}
      >
        <p className="ce-muted">{flag.description}</p>
        <SelectField label={t("stage")} value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value as ReleaseStage })} options={RELEASE_STAGES.map((s) => ({ value: s, label: t(`stage_${s}`) }))} hint={t(`stageHint_${form.stage}`)} error={f.stage ? t("unchanged") : undefined} />
        {form.stage === "PROGRESSIVE" && <TextField label={t("percent")} inputMode="numeric" hint={t("percentHint")} value={form.rolloutPercent} onChange={(e) => setForm({ ...form, rolloutPercent: e.target.value })} error={f.rollout_percent ? t("percentInvalid") : undefined} />}
        {form.stage === "SELECTED" && <TextAreaField label={t("organizations")} hint={t("organizationsHint")} rows={3} value={orgs} onChange={(e) => setOrgs(e.target.value)} error={f.organizations ? t("organizationsRequired") : undefined} />}
        <TextAreaField label={t("reason")} hint={t("reasonHint")} rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} error={f.reason ? t("reasonRequired") : undefined} />
        <MutationError error={save.lastError} inlineFields={["stage", "rollout_percent", "organizations", "reason"]} />
      </form>
    </Dialog>
  );
}

/** Feature flags with release stages: internal, selected customers, progressive, general availability, kill switch. */
export function PlatformFlags() {
  const t = useTranslations("platform.flags");
  const locale = useLocale();
  const c = useContainer();
  const flags = useApiQuery(["platform", "flags"], () => c.saas.flags());
  const [editing, setEditing] = useState<FeatureFlag | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const who = (f: FeatureFlag) => {
    const e = exposure(f);
    return e === "percent" ? t("exposure_percent", { n: f.rolloutPercent ?? 0 }) : e === "some" ? t("exposure_some", { n: f.organizations.length }) : t(`exposure_${e}`);
  };
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Notice text={notice} />
      <AsyncContent query={flags}>
        {(list) => (
          <DataTable
            caption={t("caption")}
            rows={list}
            rowKey={(f) => f.id}
            empty={t("none")}
            columns={[
              {
                key: "key",
                header: t("flag"),
                cell: (f) => (
                  <>
                    <code>{f.key}</code>
                    {f.featureId && <span className="ce-small ce-muted"> · {f.featureId}</span>}
                  </>
                ),
              },
              { key: "stage", header: t("stage"), cell: (f) => <Badge tone={stageBadge(f.stage)}>{t(`stage_${f.stage}`)}</Badge> },
              { key: "who", header: t("exposure"), cell: who },
              { key: "updated", header: t("updated"), cell: (f) => `${formatDateTime(f.updatedAt, locale)}${f.updatedByName ? ` · ${f.updatedByName}` : ""}` },
              {
                key: "act",
                header: t("actions"),
                cell: (f) => (
                  <Button size="small" variant="secondary" onClick={() => setEditing(f)} aria-label={t("changeFor", { key: f.key })}>
                    {t("change")}
                  </Button>
                ),
              },
            ]}
          />
        )}
      </AsyncContent>
      {editing && (
        <FlagDialog
          flag={editing}
          onClose={() => setEditing(null)}
          onSaved={(f) => {
            setEditing(null);
            setNotice(t("saved", { key: f.key, stage: t(`stage_${f.stage}`) }));
          }}
        />
      )}
    </>
  );
}
