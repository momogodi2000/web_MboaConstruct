"use client";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { recentFailures } from "@/di/client";
import { publicConfig } from "@/di/config";
import { collectDiagnostics, type DiagnosticItem, type DiagnosticKey, diagnosticsPayload } from "@/domain/support/diagnostics";
import { canCustomerCancel, canCustomerReopen, canCustomerReply, canRate, DEPARTMENTS, isResolved, PRIORITIES, statusTone, TICKET_STATUSES } from "@/domain/support/rules";
import { type DepartmentCode, type FeedbackType, type NewTicket, type Priority, type Satisfaction, type Ticket } from "@/domain/support/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, DefinitionList, PageHeader } from "@/presentation/design-system/components";
import { ConfirmDialog } from "@/presentation/design-system/dialog";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { formatDateTime } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { Link, useRouter } from "@/presentation/i18n/navigation";

const MODULES = Array.from({ length: 16 }, (_, i) => `M${i + 1}`);
const KEY = ["support", "mine"];

export function TicketStatusBadge({ ticket }: { ticket: Pick<Ticket, "status"> }) {
  const t = useTranslations("support.status");
  return <Badge tone={statusTone(ticket.status)}>{t(ticket.status)}</Badge>;
}

/** Shared actions of the customer support center (support_services.md §11). */
function SupportActions() {
  const t = useTranslations("support.center");
  return (
    <div className="ce-row" style={{ flexWrap: "wrap" }}>
      <Link className="ce-button" href="/account/support/new">
        {t("new")}
      </Link>
      <Link className="ce-button ce-button--secondary" href={{ pathname: "/account/support/new", query: { type: "bug" } }}>
        {t("bug")}
      </Link>
      <Link className="ce-button ce-button--secondary" href="/account/support/conversations">
        {t("chat")}
      </Link>
      <Link className="ce-button ce-button--secondary" href="/account/support/feedback">
        {t("feedback")}
      </Link>
      <Link className="ce-button ce-button--ghost" href="/help">
        {t("helpCenter")}
      </Link>
    </div>
  );
}

/** /account/support: the signed-in user's own requests. */
export function SupportHome() {
  const t = useTranslations("support.center");
  const ts = useTranslations("support.status");
  const locale = useLocale();
  const c = useContainer();
  const [status, setStatus] = useState("");
  const paged = usePaged([...KEY, status], (p) => c.support.myTickets(p, status));
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} actions={<SupportActions />} />
      <Alert tone="info">{t("privacy")}</Alert>
      <div style={{ maxWidth: 320, marginTop: 16 }}>
        <SelectField label={t("filter")} value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: "", label: t("allStatuses") }, ...TICKET_STATUSES.map((s) => ({ value: s, label: ts(s) }))]} />
      </div>
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(x) => x.id}
        empty={t("none")}
        columns={[
          { key: "ref", header: t("reference"), cell: (x) => <Link href={`/account/support/tickets/${x.id}`}>{x.reference}</Link> },
          { key: "subject", header: t("subject"), cell: (x) => x.subject },
          { key: "status", header: t("state"), cell: (x) => <TicketStatusBadge ticket={x} /> },
          { key: "shared", header: t("visibility"), cell: (x) => (x.sharedWithOrganization ? t("shared") : t("private")) },
          { key: "updated", header: t("updated"), cell: (x) => formatDateTime(x.updatedAt, locale) },
        ]}
      />
    </>
  );
}

/** /account/support/tickets/[id]: conversation with support, reopen, cancel, satisfaction. */
export function TicketDetail({ id }: { id: string }) {
  const t = useTranslations("support.ticket");
  const td = useTranslations("support.departments");
  const locale = useLocale();
  const c = useContainer();
  const key = [...KEY, "ticket", id];
  const ticket = useApiQuery(key, () => c.support.ticket(id));
  const thread = useApiQuery([...key, "messages"], () => c.support.messages(id));
  return (
    <AsyncContent query={ticket}>
      {(tk) => (
        <>
          <PageHeader title={`${tk.reference} — ${tk.subject}`} actions={<TicketStatusBadge ticket={tk} />} />
          <p className="ce-small">
            <Link href="/account/support">{t("back")}</Link>
          </p>
          <Card title={t("details")}>
            <DefinitionList
              items={[
                [t("department"), td(tk.department)],
                [t("created"), formatDateTime(tk.createdAt, locale)],
                [t("agent"), tk.assigneeName || t("unassigned")],
                [t("visibility"), tk.sharedWithOrganization ? t("shared") : t("private")],
                ...(tk.resolutionSummary ? [[t("resolution"), tk.resolutionSummary] as const] : []),
              ]}
            />
          </Card>
          <Card title={t("conversation")} style={{ marginTop: 16 }}>
            <AsyncContent query={thread}>
              {(msgs) => (
                <ol aria-label={t("conversation")} aria-live="polite" style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 12 }}>
                  {msgs.map((m) => (
                    <li key={m.id} className="ce-card" style={{ padding: 12, borderLeft: m.fromStaff ? "4px solid var(--ce-color-primary, #05488c)" : undefined }}>
                      <p className="ce-small ce-muted" style={{ margin: 0 }}>
                        {m.fromStaff ? t("fromSupport", { name: m.authorName }) : t("fromYou")} · {formatDateTime(m.createdAt, locale)}
                      </p>
                      <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{m.body}</p>
                    </li>
                  ))}
                </ol>
              )}
            </AsyncContent>
            {canCustomerReply(tk) && <ReplyForm id={id} invalidate={[key, [...key, "messages"]]} />}
          </Card>
          <TicketActions ticket={tk} invalidate={[key, KEY]} />
          {/* Stays mounted after rating so the thank-you survives the refetch (rated → no form). */}
          {isResolved(tk.status) && <SatisfactionForm ticket={tk} invalidate={[key]} />}
        </>
      )}
    </AsyncContent>
  );
}

function ReplyForm({ id, invalidate }: { id: string; invalidate: unknown[][] }) {
  const t = useTranslations("support.ticket");
  const c = useContainer();
  const [body, setBody] = useState("");
  const send = useApiMutation(() => c.support.reply(id, body), invalidate, () => setBody(""));
  const fields = useFieldErrors(send.lastError);
  return (
    <form
      className="ce-form"
      style={{ marginTop: 12 }}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate(undefined);
      }}
    >
      <TextAreaField label={t("reply")} rows={4} value={body} onChange={(e) => setBody(e.target.value)} error={fields.body} hint={t("noSecrets")} />
      <MutationError error={send.lastError} inlineFields={["body"]} />
      <Button type="submit" busy={send.isPending}>
        {t("send")}
      </Button>
    </form>
  );
}

function TicketActions({ ticket, invalidate }: { ticket: Ticket; invalidate: unknown[][] }) {
  const t = useTranslations("support.ticket");
  const tc = useTranslations("common");
  const c = useContainer();
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const reopen = useApiMutation(() => c.support.reopen(ticket.id, reason), invalidate, () => setReason(""));
  const cancel = useApiMutation(() => c.support.cancel(ticket.id), invalidate, () => setConfirm(false));
  const fields = useFieldErrors(reopen.lastError);
  if (!canCustomerReopen(ticket) && !canCustomerCancel(ticket)) return null;
  return (
    <Card title={t("actions")} style={{ marginTop: 16 }}>
      {canCustomerReopen(ticket) && (
        <form
          className="ce-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            reopen.mutate(undefined);
          }}
        >
          <TextAreaField label={t("reopenReason")} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} error={fields.reason} />
          <MutationError error={reopen.lastError} inlineFields={["reason"]} />
          <Button type="submit" variant="secondary" busy={reopen.isPending}>
            {t("reopen")}
          </Button>
        </form>
      )}
      {canCustomerCancel(ticket) && (
        <>
          <Button variant="danger" onClick={() => setConfirm(true)}>
            {t("cancel")}
          </Button>
          <MutationError error={cancel.lastError} />
          <ConfirmDialog
            open={confirm}
            title={t("cancelTitle")}
            message={t("cancelBody", { reference: ticket.reference })}
            confirmLabel={t("cancel")}
            cancelLabel={tc("cancel")}
            danger
            busy={cancel.isPending}
            onConfirm={() => cancel.mutate(undefined)}
            onCancel={() => setConfirm(false)}
          />
        </>
      )}
    </Card>
  );
}

/** CSAT after resolution: rating, resolved?, more help?, optional effort and comment; never forced. */
function SatisfactionForm({ ticket, invalidate }: { ticket: Ticket; invalidate: unknown[][] }) {
  const t = useTranslations("support.csat");
  const c = useContainer();
  const [s, setS] = useState<Partial<Satisfaction>>({ resolved: true, moreHelp: false, effort: null, comment: "" });
  const [done, setDone] = useState(false);
  const rate = useApiMutation(() => c.support.rate(ticket.id, s), invalidate, () => setDone(true));
  const fields = useFieldErrors(rate.lastError);
  if (done) {
    return (
      <Alert tone="success" role="status">
        {t("thanks")}
      </Alert>
    );
  }
  if (!canRate(ticket)) return null;
  return (
    <Card title={t("title")} style={{ marginTop: 16 }}>
      <p className="ce-muted">{t("intro")}</p>
      <form
        className="ce-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          rate.mutate(undefined);
        }}
      >
        <fieldset className="ce-field" aria-describedby={fields.rating ? "csat-rating-error" : undefined}>
          <legend>{t("rating")}</legend>
          <div className="ce-row">
            {([1, 2, 3, 4, 5] as const).map((n) => (
              <label key={n} className="ce-checkbox">
                <input type="radio" name="rating" value={n} checked={s.rating === n} onChange={() => setS({ ...s, rating: n })} />
                <span>{t(`ratings.${n}`)}</span>
              </label>
            ))}
          </div>
          {fields.rating && (
            <div id="csat-rating-error" className="ce-field__error" role="alert">
              {fields.rating}
            </div>
          )}
        </fieldset>
        <CheckboxField label={t("resolved")} checked={!!s.resolved} onChange={(e) => setS({ ...s, resolved: e.target.checked })} />
        <CheckboxField label={t("moreHelp")} checked={!!s.moreHelp} onChange={(e) => setS({ ...s, moreHelp: e.target.checked })} />
        <SelectField
          label={t("effort")}
          value={s.effort == null ? "" : String(s.effort)}
          onChange={(e) => setS({ ...s, effort: e.target.value ? Number(e.target.value) : null })}
          options={[{ value: "", label: t("effortSkip") }, ...[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: t(`efforts.${n}`) }))]}
        />
        <TextAreaField label={t("comment")} rows={3} value={s.comment ?? ""} onChange={(e) => setS({ ...s, comment: e.target.value })} error={fields.comment} />
        <MutationError error={rate.lastError} inlineFields={["rating", "comment"]} />
        <Button type="submit" busy={rate.isPending}>
          {t("submit")}
        </Button>
      </form>
    </Card>
  );
}

function browserSource(from: string) {
  const origin = window.location.origin;
  const href = from.startsWith("/") ? `${origin}${from}` : window.location.href;
  const scr = window.screen ? `${window.screen.width}×${window.screen.height}` : "";
  return {
    userAgent: navigator.userAgent,
    platform: (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform ?? "",
    language: navigator.language,
    screen: scr,
    appVersion: publicConfig.appVersion,
    href,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    online: navigator.onLine,
    now: new Date(),
    errors: recentFailures(),
  };
}

/**
 * Consented, redacted browser diagnostics (support_services.md §12): nothing is collected until
 * the user ticks the box; every item is shown and can be removed before sending.
 */
function DiagnosticsPanel({ from, items, kept, onChange }: { from: string; items: DiagnosticItem[] | null; kept: Set<DiagnosticKey>; onChange: (items: DiagnosticItem[] | null, kept: Set<DiagnosticKey>) => void }) {
  const t = useTranslations("support.diagnostics");
  return (
    <fieldset className="ce-card" style={{ padding: 16 }}>
      <legend>{t("title")}</legend>
      <p className="ce-small ce-muted">{t("intro")}</p>
      <CheckboxField
        label={t("consent")}
        checked={items !== null}
        onChange={(e) => {
          if (!e.target.checked) return onChange(null, new Set());
          const collected = collectDiagnostics(browserSource(from));
          onChange(collected, new Set(collected.map((i) => i.key)));
        }}
      />
      {items && (
        <>
          <p className="ce-small">{t("review")}</p>
          <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 8 }}>
            {items.map((i) => (
              <li key={i.key}>
                <CheckboxField
                  label={
                    <>
                      <strong>{t(`items.${i.key}`)}</strong> : <code style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{i.value}</code>
                    </>
                  }
                  checked={kept.has(i.key)}
                  onChange={(e) => {
                    const next = new Set(kept);
                    if (e.target.checked) next.add(i.key);
                    else next.delete(i.key);
                    onChange(items, next);
                  }}
                />
              </li>
            ))}
          </ul>
          <p className="ce-small ce-muted">{t("never")}</p>
        </>
      )}
    </fieldset>
  );
}

/** /account/support/new: a request (or a bug report) with optional consented diagnostics. */
export function NewTicketForm() {
  const t = useTranslations("support.new");
  const td = useTranslations("support.departments");
  const tp = useTranslations("support.priority");
  const tm = useTranslations("moduleTitles");
  const c = useContainer();
  const router = useRouter();
  const params = useSearchParams();
  const isBug = params.get("type") === "bug";
  const from = params.get("from") ?? "";
  const ctx = useApiQuery(["support", "context"], () => c.workspace.load());
  const categories = useApiQuery(["support", "categories"], () => c.support.categories());
  const memberships = ctx.data?.memberships ?? [];
  const [form, setForm] = useState<NewTicket>({
    subject: "",
    description: "",
    department: isBug ? "TECHNICAL" : "GENERAL",
    categoryId: "",
    module: /^M\d{1,2}$/.test(params.get("module") ?? "") ? (params.get("module") as string) : "",
    urgency: "P3",
    organizationId: null,
    projectId: null,
    shareWithOrganization: false,
    diagnosticsId: null,
    expected: "",
    actual: "",
    steps: "",
  });
  const [diag, setDiag] = useState<{ items: DiagnosticItem[] | null; kept: Set<DiagnosticKey> }>({ items: null, kept: new Set() });
  // `?organization=` (from a workspace's support page) preselects that workspace, only when the user belongs to it.
  const preset = memberships.find((m) => m.organizationId === params.get("organization"))?.organizationId ?? null;
  const orgId = form.organizationId ?? preset ?? ctx.data?.activeOrganization?.id ?? memberships[0]?.organizationId ?? null;
  const create = useApiMutation(
    async () => {
      const diagnosticsId = diag.items && diag.kept.size > 0 ? (await c.support.sendDiagnostics(diagnosticsPayload(diag.items, diag.kept))).id : null;
      return c.support.create({ ...form, organizationId: orgId, diagnosticsId });
    },
    [KEY],
    (tk) => router.push(`/account/support/tickets/${tk.id}`),
  );
  const fields = useFieldErrors(create.lastError);
  const set = <K extends keyof NewTicket>(k: K, v: NewTicket[K]) => setForm({ ...form, [k]: v });
  return (
    <>
      <PageHeader title={isBug ? t("bugTitle") : t("title")} description={t("intro")} />
      <Alert tone="warning">{t("noSecrets")}</Alert>
      <form
        className="ce-form"
        style={{ marginTop: 16, maxWidth: 760 }}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate(undefined);
        }}
      >
        {memberships.length > 0 && (
          <SelectField label={t("organization")} value={orgId ?? ""} onChange={(e) => set("organizationId", e.target.value || null)} options={memberships.map((m) => ({ value: m.organizationId, label: m.organizationName }))} />
        )}
        <SelectField label={t("department")} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value as DepartmentCode, categoryId: "" })} options={DEPARTMENTS.map((d) => ({ value: d, label: td(d) }))} hint={t("departmentHint")} />
        <SelectField
          label={t("category")}
          value={form.categoryId}
          onChange={(e) => set("categoryId", e.target.value)}
          options={[{ value: "", label: t("noCategory") }, ...(categories.data ?? []).filter((x) => x.department === form.department).map((x) => ({ value: x.id, label: x.name }))]}
        />
        <SelectField label={t("module")} value={form.module} onChange={(e) => set("module", e.target.value)} options={[{ value: "", label: t("noModule") }, ...MODULES.map((m) => ({ value: m, label: `${m} — ${tm(m)}` }))]} />
        <SelectField label={t("urgency")} value={form.urgency} onChange={(e) => set("urgency", e.target.value as Priority)} options={PRIORITIES.map((p) => ({ value: p, label: tp(p) }))} hint={t("urgencyHint")} error={fields.urgency} />
        <TextField label={t("subject")} value={form.subject} onChange={(e) => set("subject", e.target.value)} error={fields.subject} required />
        <TextAreaField label={t("description")} rows={6} value={form.description} onChange={(e) => set("description", e.target.value)} error={fields.description} required />
        {isBug && (
          <>
            <TextAreaField label={t("steps")} rows={4} value={form.steps} onChange={(e) => set("steps", e.target.value)} error={fields.steps} />
            <TextAreaField label={t("expected")} rows={2} value={form.expected} onChange={(e) => set("expected", e.target.value)} error={fields.expected} />
            <TextAreaField label={t("actual")} rows={2} value={form.actual} onChange={(e) => set("actual", e.target.value)} error={fields.actual} />
          </>
        )}
        <CheckboxField label={t("share")} hint={t("shareHint")} checked={form.shareWithOrganization} onChange={(e) => set("shareWithOrganization", e.target.checked)} />
        <DiagnosticsPanel from={from} items={diag.items} kept={diag.kept} onChange={(items, kept) => setDiag({ items, kept })} />
        <MutationError error={create.lastError} inlineFields={["subject", "description", "urgency", "steps", "expected", "actual"]} />
        <Button type="submit" busy={create.isPending}>
          {t("submit")}
        </Button>
      </form>
    </>
  );
}

/**
 * /account/support/conversations: live chat. Never shows a false availability: when no agent is
 * online the configured hours are shown and the message becomes a ticket with a reference.
 */
export function LiveChat() {
  const t = useTranslations("support.chat");
  const td = useTranslations("support.departments");
  const c = useContainer();
  const [department, setDepartment] = useState<DepartmentCode>("GENERAL");
  const [first, setFirst] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [converted, setConverted] = useState<string | null>(null);
  const availability = useApiQuery(["support", "availability", department], () => c.support.availability(department));
  const start = useApiMutation(() => c.support.startChat(department, first), [], (conv) => {
    setFirst("");
    if (conv.status === "CONVERTED") setConverted(conv.ticketReference ?? "");
    else setConversationId(conv.id);
  });
  const fields = useFieldErrors(start.lastError);
  if (conversationId) return <ChatRoom id={conversationId} />;
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {converted !== null ? (
        <Alert tone="success" role="status" title={t("convertedTitle")}>
          {t("converted", { reference: converted })} <Link href="/account/support">{t("followUp")}</Link>
        </Alert>
      ) : (
        <form
          className="ce-form"
          style={{ maxWidth: 640 }}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            start.mutate(undefined);
          }}
        >
          <SelectField label={t("department")} value={department} onChange={(e) => setDepartment(e.target.value as DepartmentCode)} options={DEPARTMENTS.map((d) => ({ value: d, label: td(d) }))} />
          <AsyncContent query={availability}>
            {(a) =>
              a.online ? (
                <Alert tone="success" role="status">
                  {t("online")}
                </Alert>
              ) : (
                <Alert tone="info" role="status">
                  {t("offline", { hours: a.hours || t("hoursUnknown") })}
                </Alert>
              )
            }
          </AsyncContent>
          <TextAreaField label={t("message")} rows={4} value={first} onChange={(e) => setFirst(e.target.value)} error={fields.body} hint={t("noSecrets")} />
          <MutationError error={start.lastError} inlineFields={["body"]} />
          <Button type="submit" busy={start.isPending}>
            {availability.data?.online ? t("start") : t("leaveMessage")}
          </Button>
        </form>
      )}
    </>
  );
}

function ChatRoom({ id }: { id: string }) {
  const t = useTranslations("support.chat");
  const locale = useLocale();
  const c = useContainer();
  const key = ["support", "chat", id];
  // REST fallback of the planned WebSocket channel: ordered messages, re-read on each poll so a
  // missed message is recovered.
  const messages = useApiQuery(key, () => c.support.chatMessages(id, 0), { refetchInterval: 4000 });
  const [body, setBody] = useState("");
  const send = useApiMutation(() => c.support.sendChat(id, body), [key], () => setBody(""));
  const fields = useFieldErrors(send.lastError);
  return (
    <>
      <PageHeader title={t("roomTitle")} />
      <Card title={t("messages")}>
        <AsyncContent query={messages}>
          {(list) => (
            <ol aria-live="polite" aria-label={t("messages")} style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
              {list.map((m) => (
                <li key={m.id} className="ce-card" style={{ padding: 10 }}>
                  <p className="ce-small ce-muted" style={{ margin: 0 }}>
                    {m.fromStaff ? t("agent", { name: m.authorName }) : t("you")} · {formatDateTime(m.createdAt, locale)}
                  </p>
                  <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{m.body}</p>
                </li>
              ))}
            </ol>
          )}
        </AsyncContent>
        <form
          className="ce-form"
          style={{ marginTop: 12 }}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate(undefined);
          }}
        >
          <TextAreaField label={t("reply")} rows={3} value={body} onChange={(e) => setBody(e.target.value)} error={fields.body} hint={t("noSecrets")} />
          <MutationError error={send.lastError} inlineFields={["body"]} />
          <Button type="submit" busy={send.isPending}>
            {t("send")}
          </Button>
        </form>
      </Card>
    </>
  );
}

const FEEDBACK_TYPES: FeedbackType[] = ["FEATURE_REQUEST", "IMPROVEMENT", "USABILITY", "PERFORMANCE", "BUG_REPORT", "DOCUMENTATION", "TRANSLATION", "INTEGRATION", "PRICING", "OTHER"];

/** /account/support/feedback: suggestions and their review state (10 states). */
export function FeedbackCenter() {
  const t = useTranslations("support.feedback");
  const tt = useTranslations("support.feedbackTypes");
  const tst = useTranslations("support.feedbackStatus");
  const tm = useTranslations("moduleTitles");
  const locale = useLocale();
  const c = useContainer();
  const key = ["support", "feedback"];
  const paged = usePaged(key, (p) => c.support.feedback(p));
  const [form, setForm] = useState({ type: "FEATURE_REQUEST" as FeedbackType, title: "", description: "", module: "" });
  const [notice, setNotice] = useState(false);
  const submit = useApiMutation(() => c.support.submitFeedback(form), [key], () => {
    setForm({ ...form, title: "", description: "" });
    setNotice(true);
  });
  const fields = useFieldErrors(submit.lastError);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        rowKey={(f) => f.id}
        empty={t("none")}
        columns={[
          { key: "title", header: t("titleField"), cell: (f) => f.title },
          { key: "type", header: t("type"), cell: (f) => tt(f.type) },
          { key: "status", header: t("state"), cell: (f) => <Badge tone={f.status === "RELEASED" ? "success" : f.status === "DECLINED" ? "neutral" : "info"}>{tst(f.status)}</Badge> },
          { key: "date", header: t("date"), cell: (f) => formatDateTime(f.createdAt, locale) },
        ]}
      />
      <Card title={t("new")} style={{ marginTop: 16 }}>
        {notice && (
          <Alert tone="success" role="status">
            {t("sent")}
          </Alert>
        )}
        <form
          className="ce-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setNotice(false);
            submit.mutate(undefined);
          }}
        >
          <SelectField label={t("type")} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as FeedbackType })} options={FEEDBACK_TYPES.map((x) => ({ value: x, label: tt(x) }))} />
          <SelectField label={t("module")} value={form.module} onChange={(e) => setForm({ ...form, module: e.target.value })} options={[{ value: "", label: t("noModule") }, ...MODULES.map((m) => ({ value: m, label: `${m} — ${tm(m)}` }))]} />
          <TextField label={t("titleField")} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} error={fields.title} required />
          <TextAreaField label={t("description")} rows={5} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} error={fields.description} />
          <MutationError error={submit.lastError} inlineFields={["title", "description"]} />
          <Button type="submit" busy={submit.isPending}>
            {t("submit")}
          </Button>
        </form>
      </Card>
    </>
  );
}
