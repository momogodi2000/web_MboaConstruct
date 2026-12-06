"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { CONTRACT_STATUSES, isLateObligation, isOpenClaim } from "@/domain/contracts/rules";
import { type Claim, type ClaimDecision, type Contract, type ContractStatus } from "@/domain/contracts/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, DefinitionList, PageHeader } from "@/presentation/design-system/components";
import { Dialog } from "@/presentation/design-system/dialog";
import { SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { formatDate, money, statusTone } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { Link } from "@/presentation/i18n/navigation";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

const today = () => new Date().toISOString().slice(0, 10);
const EMPTY_DECISION: ClaimDecision = { outcome: "ACCEPTED", reason: "", amountGranted: "", daysGranted: "" };

/** A claim outcome is a person's decision with a written reason; nothing is computed for them. */
function ClaimDecisionForm({ claim, onClose, onDone }: { claim: Claim; onClose: () => void; onDone: (c: Claim) => void }) {
  const t = useTranslations("operations.contracts");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const [d, setD] = useState<ClaimDecision>(EMPTY_DECISION);
  const decide = useApiMutation(() => c.contracts.decideClaim(w.orgId, claim, d), [["operations", w.orgId, "contracts"]], onDone);
  const fields = useFieldErrors(decide.lastError);
  const claimed = [claim.amountClaimed ? money(claim.amountClaimed, locale) : null, claim.daysClaimed != null ? t("days", { n: claim.daysClaimed }) : null].filter(Boolean).join(" · ") || "—";
  return (
    <section className="ce-card ce-stack" style={{ padding: 12 }} aria-label={t("decideTitle", { reference: claim.reference })}>
      <h4 style={{ margin: 0 }}>{t("decideTitle", { reference: claim.reference })}</h4>
      <Alert tone="info">{t("humanDecision")}</Alert>
      <DefinitionList
        items={[
          [t("claimType"), t(`claim_${claim.type}`)],
          [t("claimed"), claimed],
        ]}
      />
      <SelectField
        label={t("outcome")}
        value={d.outcome}
        onChange={(e) => setD({ ...d, outcome: e.target.value as ClaimDecision["outcome"] })}
        options={(["ACCEPTED", "PARTIALLY_ACCEPTED", "REJECTED"] as const).map((o) => ({ value: o, label: t(`outcome_${o}`) }))}
      />
      {d.outcome === "PARTIALLY_ACCEPTED" && (
        <>
          <TextField label={t("amountGranted")} inputMode="decimal" value={d.amountGranted} onChange={(e) => setD({ ...d, amountGranted: e.target.value })} error={fields.amount_granted ? t("amountInvalid") : undefined} />
          <TextField label={t("daysGranted")} inputMode="numeric" value={d.daysGranted} onChange={(e) => setD({ ...d, daysGranted: e.target.value })} error={fields.days_granted ? t("daysInvalid") : undefined} />
        </>
      )}
      <TextAreaField label={t("reason")} hint={t("reasonHint")} rows={3} maxLength={2000} value={d.reason} onChange={(e) => setD({ ...d, reason: e.target.value })} error={fields.reason ? t("reasonRequired") : undefined} />
      <MutationError error={decide.lastError} inlineFields={["reason", "amount_granted", "days_granted"]} orgId={w.orgId} />
      <div className="ce-row" style={{ gap: 8 }}>
        <Button variant="secondary" onClick={onClose}>
          {tc("cancel")}
        </Button>
        <Button busy={decide.isPending} onClick={() => decide.mutate(undefined)}>
          {t("recordDecision")}
        </Button>
      </div>
    </section>
  );
}

function ContractDetail({ contract, onChanged }: { contract: Contract; onChanged: (c: Contract) => void }) {
  const t = useTranslations("operations.contracts");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const canWrite = w.can("M3-18", true);
  const key = ["operations", w.orgId, "contracts", contract.id];
  const claims = useApiQuery([...key, "claims"], () => c.contracts.claims(w.orgId, contract.id));
  const obligations = useApiQuery([...key, "obligations"], () => c.contracts.obligations(w.orgId, contract.id));
  const [note, setNote] = useState("");
  const [deciding, setDeciding] = useState<Claim | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const move = useApiMutation((to: ContractStatus) => c.contracts.transition(w.orgId, contract, to, note), [["operations", w.orgId, "contracts"]], (r) => {
    setNote("");
    setNotice(t("moved", { status: t(`status_${r.status}`) }));
    onChanged(r);
  });
  return (
    <div className="ce-stack">
      <DefinitionList
        items={[
          [t("kind"), t(`kind_${contract.kind}`)],
          [t("counterparty"), contract.counterparty],
          [t("project"), contract.projectName ?? "—"],
          [t("value"), money(contract.value, locale)],
          [t("period"), `${formatDate(contract.startDate, locale)} → ${formatDate(contract.endDate, locale)}`],
          [t("status"), <Badge key="s" tone={statusTone(contract.status)}>{t(`status_${contract.status}`)}</Badge>],
        ]}
      />
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      {canWrite && contract.allowedTransitions.length > 0 && (
        <fieldset className="ce-stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 600 }}>{t("lifecycle")}</legend>
          <TextAreaField label={t("note")} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="ce-row" style={{ gap: 8, flexWrap: "wrap" }}>
            {contract.allowedTransitions.map((to) => (
              <Button key={to} size="small" variant="secondary" busy={move.isPending && move.variables === to} onClick={() => move.mutate(to)}>
                {t("moveTo", { status: t(`status_${to}`) })}
              </Button>
            ))}
          </div>
          <MutationError error={move.lastError} orgId={w.orgId} />
        </fieldset>
      )}
      <h3 style={{ margin: 0 }}>{t("claims")}</h3>
      <AsyncContent query={claims} orgId={w.orgId}>
        {(list) => (
          <DataTable
            caption={t("claimsCaption", { reference: contract.reference })}
            rows={list}
            rowKey={(x) => x.id}
            empty={t("noClaims")}
            columns={[
              { key: "ref", header: t("reference"), cell: (x) => <code>{x.reference}</code> },
              { key: "title", header: t("claimTitle"), cell: (x) => `${x.title} · ${t(`claim_${x.type}`)}` },
              { key: "claimed", header: t("claimed"), cell: (x) => [x.amountClaimed ? money(x.amountClaimed, locale) : null, x.daysClaimed != null ? t("days", { n: x.daysClaimed }) : null].filter(Boolean).join(" · ") || "—" },
              {
                key: "state",
                header: t("status"),
                cell: (x) => (
                  <>
                    <Badge tone={statusTone(x.status)}>{t(`claimStatus_${x.status}`)}</Badge>
                    {x.decidedByName && (
                      <span className="ce-small ce-muted">
                        {" "}
                        {t("decidedBy", { name: x.decidedByName })}
                      </span>
                    )}
                  </>
                ),
              },
              {
                key: "act",
                header: t("actions"),
                cell: (x) =>
                  canWrite && x.canDecide && isOpenClaim(x) ? (
                    <Button size="small" onClick={() => setDeciding(x)} aria-label={t("decideFor", { reference: x.reference })}>
                      {t("decide")}
                    </Button>
                  ) : (
                    x.decisionReason || "—"
                  ),
              },
            ]}
          />
        )}
      </AsyncContent>
      <h3 style={{ margin: 0 }}>{t("obligations")}</h3>
      <AsyncContent query={obligations} orgId={w.orgId}>
        {(list) => (
          <DataTable
            caption={t("obligationsCaption", { reference: contract.reference })}
            rows={list}
            rowKey={(o) => o.id}
            empty={t("noObligations")}
            columns={[
              { key: "title", header: t("obligation"), cell: (o) => o.title },
              { key: "party", header: t("party"), cell: (o) => t(`party_${o.party}`) },
              { key: "due", header: t("due"), cell: (o) => (isLateObligation(o, today()) ? <Badge tone="danger">{t("late", { date: formatDate(o.dueDate, locale) })}</Badge> : formatDate(o.dueDate, locale)) },
              { key: "status", header: t("status"), cell: (o) => <Badge tone={statusTone(o.status)}>{t(`obligation_${o.status}`)}</Badge> },
            ]}
          />
        )}
      </AsyncContent>
      <p className="ce-small">
        {t("m13Links")}{" "}
        <Link href={`/workspace/${w.orgId}/insights/compliance`}>{t("m13LinkLabel")}</Link>
      </p>
      {deciding && (
        <ClaimDecisionForm
          key={deciding.id}
          claim={deciding}
          onClose={() => setDeciding(null)}
          onDone={(r) => {
            setDeciding(null);
            setNotice(t(`decided_${r.status}`, { reference: r.reference }));
            void claims.refetch();
          }}
        />
      )}
    </div>
  );
}

/** M16 Contracts: 12-state lifecycle, claims decided by a person, obligations; M13 links. */
export function ContractRegister() {
  const t = useTranslations("operations.contracts");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const [status, setStatus] = useState<ContractStatus | "">("");
  const paged = usePaged(["operations", w.orgId, "contracts", status], (p) => c.contracts.contracts(w.orgId, p, status || undefined));
  const [open, setOpen] = useState<Contract | null>(null);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <SelectField
        label={t("status")}
        value={status}
        onChange={(e) => setStatus(e.target.value as ContractStatus | "")}
        options={[{ value: "", label: t("allStatuses") }, ...CONTRACT_STATUSES.map((s) => ({ value: s, label: t(`status_${s}`) }))]}
        style={{ maxWidth: 280 }}
      />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(x) => x.id}
        empty={t("none")}
        columns={[
          { key: "ref", header: t("reference"), cell: (x) => <code>{x.reference}</code> },
          { key: "title", header: t("contractTitle"), cell: (x) => `${x.title} · ${x.counterparty}` },
          { key: "kind", header: t("kind"), cell: (x) => t(`kind_${x.kind}`) },
          { key: "value", header: t("value"), cell: (x) => money(x.value, locale) },
          { key: "status", header: t("status"), cell: (x) => <Badge tone={statusTone(x.status)}>{t(`status_${x.status}`)}</Badge> },
          {
            key: "open",
            header: t("actions"),
            cell: (x) => (
              <Button size="small" variant="secondary" onClick={() => setOpen(x)} aria-label={t("openFor", { reference: x.reference })}>
                {t("details")}
              </Button>
            ),
          },
        ]}
      />
      <Dialog
        open={!!open}
        title={open ? `${open.reference} — ${open.title}` : ""}
        onClose={() => setOpen(null)}
        actions={
          <Button variant="secondary" onClick={() => setOpen(null)}>
            {tc("close")}
          </Button>
        }
      >
        {open && <ContractDetail contract={open} onChanged={setOpen} />}
      </Dialog>
    </>
  );
}
