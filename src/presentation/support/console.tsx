"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { canActOnTickets, type ConsoleSection, consoleSections, sectionFromSegment, sectionSegment, TICKET_VIEWS } from "@/domain/support/console";
import { DEPARTMENTS, ESCALATIONS, FEEDBACK_STATUSES, PRIORITIES, priorityTone, slaState, staffTransitions, TICKET_STATUSES } from "@/domain/support/rules";
import {
  type DepartmentCode,
  type EscalationType,
  type FeedbackStatus,
  type FeedbackType,
  type Incident,
  type IncidentComponent,
  type IncidentStatus,
  type KbStatus,
  type Priority,
  type SupportMetric,
  type Ticket,
  type TicketStatus,
  type TicketView,
} from "@/domain/support/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { DenialNotice } from "@/presentation/access/denial-notice";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, DefinitionList, KpiCard, PageHeader } from "@/presentation/design-system/components";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { formatDateTime } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { Link } from "@/presentation/i18n/navigation";
import { usePlatform } from "@/presentation/platform/platform-context";
import { TicketStatusBadge } from "./support-center";

const BASE = "/super-admin/support";
const href = (s: ConsoleSection) => (sectionSegment(s) ? `${BASE}/${sectionSegment(s)}` : BASE);
const KEY = ["support", "console"];

function PriorityBadge({ priority }: { priority: Priority }) {
  const t = useTranslations("support.priority");
  return <Badge tone={priorityTone(priority)}>{t(priority)}</Badge>;
}

function Sla({ due, done }: { due: string | null; done: string | null }) {
  const t = useTranslations("support.sla");
  const s = slaState(due, done);
  if (s.state === "none") return <span className="ce-muted">—</span>;
  if (s.state === "met") return <Badge tone="success">{t("met")}</Badge>;
  if (s.state === "breached") return <Badge tone="danger">{done ? t("breachedDone") : t("breached", { minutes: s.minutes })}</Badge>;
  return <Badge tone={s.minutes < 60 ? "warning" : "info"}>{t("left", { minutes: s.minutes })}</Badge>;
}

/** Super Admin support center: 21 sections (support_services.md §14), least privilege per sub-role. */
export function SupportConsole({ segments }: { segments: readonly string[] }) {
  const t = useTranslations("support.console");
  const p = usePlatform();
  const allowed = consoleSections(p.subRole);
  const ticketId = segments[0] === "tickets" && segments[1] ? segments[1] : null;
  const section = sectionFromSegment(segments[0]);
  if (!section || (segments.length > 1 && !ticketId) || !allowed.includes(section)) return <DenialNotice reason="permission" />;
  return (
    <div className="ce-support-console" style={{ display: "grid", gridTemplateColumns: "minmax(180px, 220px) 1fr", gap: 24, alignItems: "start" }}>
      <nav aria-label={t("nav")} className="ce-card" style={{ padding: 12 }}>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 4 }}>
          {allowed.map((s) => (
            <li key={s}>
              <Link href={href(s)} aria-current={s === section && !ticketId ? "page" : undefined} className="ce-small">
                {t(`sections.${s}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div style={{ minWidth: 0 }}>{ticketId ? <TicketWorkspace id={ticketId} /> : <Section section={section} />}</div>
    </div>
  );
}

function Section({ section }: { section: ConsoleSection }) {
  const view = TICKET_VIEWS[section];
  if (view) return <TicketQueue view={view} section={section} />;
  switch (section) {
    case "overview":
      return <Overview />;
    case "inbox":
      return <Inbox />;
    case "conversations":
      return <Conversations />;
    case "customers":
      return <Customers />;
    case "departments":
      return <Departments />;
    case "agents":
      return <Agents />;
    case "sla":
      return <SlaPolicies />;
    case "knowledgeBase":
      return <KnowledgeBase />;
    case "cannedResponses":
      return <CannedResponses />;
    case "bugReports":
      return <FeedbackQueue type="BUG_REPORT" section="bugReports" />;
    case "featureRequests":
      return <FeedbackQueue type="FEATURE_REQUEST" section="featureRequests" />;
    case "complaints":
      return <Complaints />;
    case "customerSuccess":
      return <CustomerSuccess />;
    case "incidents":
      return <Incidents />;
    case "analytics":
      return <Analytics />;
    default:
      return <Settings />;
  }
}

function MetricValue({ m }: { m: SupportMetric }) {
  const t = useTranslations("support.metrics");
  const locale = useLocale();
  if (m.value === null) return <span className="ce-muted">{t("unavailable")}</span>;
  const n = new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: 1 }).format(m.value);
  return <>{t(`units.${m.unit}`, { value: n })}</>;
}

/** Metrics come from the API only; anything it cannot compute is shown as unavailable, never estimated. */
function Overview() {
  const t = useTranslations("support.console");
  const tm = useTranslations("support.metrics");
  const c = useContainer();
  const p = usePlatform();
  // Metrics are for agents and supervisors; knowledge-base editors get their shortcuts only.
  const agent = canActOnTickets(p.subRole);
  const metrics = useApiQuery([...KEY, "metrics"], () => c.supportConsole.metrics(), { enabled: agent });
  if (!agent) {
    return (
      <>
        <PageHeader title={t("sections.overview")} description={t("editorIntro")} />
        <div className="ce-row" style={{ flexWrap: "wrap" }}>
          {consoleSections(p.subRole)
            .filter((s) => s !== "overview")
            .map((s) => (
              <Link key={s} className="ce-button ce-button--secondary" href={href(s)}>
                {t(`sections.${s}`)}
              </Link>
            ))}
        </div>
      </>
    );
  }
  return (
    <>
      <PageHeader title={t("sections.overview")} description={t("overviewIntro")} />
      <AsyncContent query={metrics}>
        {(list) => (
          <div className="ce-grid">
            {list.slice(0, 4).map((m) => (
              <KpiCard key={m.key} label={tm.has(`keys.${m.key}`) ? tm(`keys.${m.key}`) : m.key} value={<MetricValue m={m} />} />
            ))}
          </div>
        )}
      </AsyncContent>
      <div className="ce-row" style={{ marginTop: 16, flexWrap: "wrap" }}>
        <Link className="ce-button" href={href("inbox")}>
          {t("sections.inbox")}
        </Link>
        <Link className="ce-button ce-button--secondary" href={href("overdue")}>
          {t("sections.overdue")}
        </Link>
        <Link className="ce-button ce-button--secondary" href={href("analytics")}>
          {t("sections.analytics")}
        </Link>
      </div>
    </>
  );
}

function TicketTable({ view, filters, caption }: { view: TicketView; filters: { status: TicketStatus | ""; priority: Priority | ""; department: DepartmentCode | ""; search: string }; caption: string }) {
  const t = useTranslations("support.console");
  const locale = useLocale();
  const c = useContainer();
  const paged = usePaged([...KEY, "tickets", view, filters], (p) => c.supportConsole.tickets({ view, ...filters }, p));
  return (
    <PagedTable
      caption={caption}
      paged={paged}
      rowKey={(x) => x.id}
      empty={t("noTickets")}
      columns={[
        { key: "ref", header: t("reference"), cell: (x) => <Link href={`${BASE}/tickets/${x.id}`}>{x.reference}</Link> },
        { key: "subject", header: t("subject"), cell: (x) => x.subject },
        { key: "customer", header: t("customer"), cell: (x) => `${x.requesterName}${x.organizationName ? ` · ${x.organizationName}` : ""}` },
        { key: "priority", header: t("priority"), cell: (x) => <PriorityBadge priority={x.priority} /> },
        { key: "status", header: t("state"), cell: (x) => <TicketStatusBadge ticket={x} /> },
        { key: "agent", header: t("agent"), cell: (x) => x.assigneeName || t("unassigned") },
        { key: "sla", header: t("sla"), cell: (x) => (x.firstResponseAt ? <Sla due={x.resolutionDue} done={x.resolvedAt} /> : <Sla due={x.firstResponseDue} done={null} />) },
        { key: "updated", header: t("updated"), cell: (x) => formatDateTime(x.updatedAt, locale) },
      ]}
    />
  );
}

function TicketQueue({ view, section }: { view: TicketView; section: ConsoleSection }) {
  const t = useTranslations("support.console");
  const ts = useTranslations("support.status");
  const tp = useTranslations("support.priority");
  const td = useTranslations("support.departments");
  const [filters, setFilters] = useState({ status: "" as TicketStatus | "", priority: "" as Priority | "", department: "" as DepartmentCode | "", search: "" });
  const [search, setSearch] = useState("");
  return (
    <>
      <PageHeader title={t(`sections.${section}`)} />
      <form
        className="ce-row"
        style={{ flexWrap: "wrap", alignItems: "flex-end" }}
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setFilters({ ...filters, search });
        }}
      >
        <SelectField label={t("state")} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value as TicketStatus | "" })} options={[{ value: "", label: t("any") }, ...TICKET_STATUSES.map((s) => ({ value: s, label: ts(s) }))]} />
        <SelectField label={t("priority")} value={filters.priority} onChange={(e) => setFilters({ ...filters, priority: e.target.value as Priority | "" })} options={[{ value: "", label: t("any") }, ...PRIORITIES.map((s) => ({ value: s, label: tp(s) }))]} />
        <SelectField label={t("department")} value={filters.department} onChange={(e) => setFilters({ ...filters, department: e.target.value as DepartmentCode | "" })} options={[{ value: "", label: t("any") }, ...DEPARTMENTS.map((s) => ({ value: s, label: td(s) }))]} />
        <TextField label={t("search")} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button type="submit" variant="secondary">
          {t("apply")}
        </Button>
      </form>
      <TicketTable view={view} filters={filters} caption={t(`sections.${section}`)} />
    </>
  );
}

function Inbox() {
  const t = useTranslations("support.console");
  const none = { status: "" as const, priority: "" as const, department: "" as const, search: "" };
  return (
    <>
      <PageHeader title={t("sections.inbox")} description={t("inboxIntro")} />
      <Card title={t("sections.unassigned")}>
        <TicketTable view="unassigned" filters={none} caption={t("sections.unassigned")} />
      </Card>
      <Card title={t("sections.conversations")} style={{ marginTop: 16 }}>
        <ConversationTable />
      </Card>
    </>
  );
}

function ConversationTable() {
  const t = useTranslations("support.console");
  const tc = useTranslations("support.conversationStatus");
  const td = useTranslations("support.departments");
  const locale = useLocale();
  const c = useContainer();
  const paged = usePaged([...KEY, "conversations"], (p) => c.supportConsole.conversations(p));
  return (
    <PagedTable
      caption={t("sections.conversations")}
      paged={paged}
      rowKey={(x) => x.id}
      empty={t("noConversations")}
      columns={[
        { key: "customer", header: t("customer"), cell: (x) => x.customerName },
        { key: "department", header: t("department"), cell: (x) => td(x.department) },
        { key: "status", header: t("state"), cell: (x) => <Badge tone={x.status === "WAITING" ? "warning" : "info"}>{tc(x.status)}</Badge> },
        { key: "last", header: t("lastMessage"), cell: (x) => x.lastMessage },
        { key: "ticket", header: t("reference"), cell: (x) => x.ticketReference ?? "—" },
        { key: "created", header: t("created"), cell: (x) => formatDateTime(x.createdAt, locale) },
      ]}
    />
  );
}

function Conversations() {
  const t = useTranslations("support.console");
  return (
    <>
      <PageHeader title={t("sections.conversations")} description={t("conversationsIntro")} />
      <ConversationTable />
    </>
  );
}

function Customers() {
  const t = useTranslations("support.console");
  return (
    <>
      <PageHeader title={t("sections.customers")} />
      <Alert tone="info">{t("customersIntro")}</Alert>
      <p style={{ marginTop: 16 }}>
        <Link className="ce-button" href="/super-admin/organizations">
          {t("openOrganizations")}
        </Link>
      </p>
    </>
  );
}

function Departments() {
  const t = useTranslations("support.console");
  const c = useContainer();
  const q = useApiQuery([...KEY, "departments"], () => c.supportConsole.departments());
  return (
    <>
      <PageHeader title={t("sections.departments")} />
      <AsyncContent query={q}>
        {(list) => (
          <DataTable
            caption={t("sections.departments")}
            rows={list}
            rowKey={(d) => d.code}
            columns={[
              { key: "name", header: t("name"), cell: (d) => d.name },
              { key: "hours", header: t("hours"), cell: (d) => d.hours || "—" },
              { key: "online", header: t("availability"), cell: (d) => <Badge tone={d.isOnline ? "success" : "neutral"}>{d.isOnline ? t("online") : t("offline")}</Badge> },
            ]}
          />
        )}
      </AsyncContent>
    </>
  );
}

function Agents() {
  const t = useTranslations("support.console");
  const td = useTranslations("support.departments");
  const tg = useTranslations("support.groups");
  const c = useContainer();
  const q = useApiQuery([...KEY, "agents"], () => c.supportConsole.agents());
  return (
    <>
      <PageHeader title={t("sections.agents")} />
      <AsyncContent query={q}>
        {(list) => (
          <DataTable
            caption={t("sections.agents")}
            rows={list}
            rowKey={(a) => a.id}
            columns={[
              { key: "name", header: t("name"), cell: (a) => a.name },
              { key: "email", header: t("email"), cell: (a) => a.email },
              { key: "groups", header: t("groups"), cell: (a) => a.groups.map((g) => (tg.has(g) ? tg(g) : g)).join(", ") || "—" },
              { key: "departments", header: t("departmentsCol"), cell: (a) => a.departments.map((d) => td(d)).join(", ") || "—" },
              { key: "online", header: t("availability"), cell: (a) => <Badge tone={a.isOnline ? "success" : "neutral"}>{a.isOnline ? t("online") : t("offline")}</Badge> },
              { key: "open", header: t("openTickets"), numeric: true, cell: (a) => a.openTickets },
            ]}
          />
        )}
      </AsyncContent>
    </>
  );
}

const minutes = (m: number | null, t: (k: string, v?: Record<string, string | number>) => string) => (m === null ? t("none") : m % 60 === 0 ? t("hours", { n: m / 60 }) : t("minutes", { n: m }));

function SlaPolicies() {
  const t = useTranslations("support.console");
  const c = useContainer();
  const q = useApiQuery([...KEY, "sla"], () => c.supportConsole.slaPolicies());
  return (
    <>
      <PageHeader title={t("sections.sla")} description={t("slaIntro")} />
      <AsyncContent query={q}>
        {(list) => (
          <DataTable
            caption={t("sections.sla")}
            rows={list}
            rowKey={(s) => s.id}
            columns={[
              { key: "name", header: t("name"), cell: (s) => s.name },
              { key: "tier", header: t("tier"), cell: (s) => s.supportTier },
              { key: "priority", header: t("priority"), cell: (s) => <PriorityBadge priority={s.priority} /> },
              { key: "first", header: t("firstResponse"), cell: (s) => minutes(s.firstResponseMinutes, t) },
              { key: "resolution", header: t("resolution"), cell: (s) => minutes(s.resolutionMinutes, t) },
              { key: "hours", header: t("businessHours"), cell: (s) => (s.businessHoursOnly ? t("yes") : t("no")) },
            ]}
          />
        )}
      </AsyncContent>
    </>
  );
}

const KB_STATUSES: KbStatus[] = ["DRAFT", "REVIEW", "PUBLISHED", "ARCHIVED"];

function KnowledgeBase() {
  const t = useTranslations("support.console");
  const tk = useTranslations("support.kbStatus");
  const c = useContainer();
  const [status, setStatus] = useState<KbStatus | "">("");
  const key = [...KEY, "kb", status];
  const paged = usePaged(key, (p) => c.supportConsole.articles(p, status));
  const change = useApiMutation((v: { slug: string; status: KbStatus }) => c.supportConsole.setArticleStatus(v.slug, v.status), [[...KEY, "kb"]]);
  return (
    <>
      <PageHeader title={t("sections.knowledgeBase")} description={t("kbIntro")} />
      <div style={{ maxWidth: 280 }}>
        <SelectField label={t("state")} value={status} onChange={(e) => setStatus(e.target.value as KbStatus | "")} options={[{ value: "", label: t("any") }, ...KB_STATUSES.map((s) => ({ value: s, label: tk(s) }))]} />
      </div>
      <MutationError error={change.lastError} />
      <PagedTable
        caption={t("sections.knowledgeBase")}
        paged={paged}
        rowKey={(a) => a.slug}
        empty={t("noArticles")}
        columns={[
          { key: "title", header: t("articleTitle"), cell: (a) => a.title },
          { key: "category", header: t("category"), cell: (a) => a.categoryName },
          { key: "status", header: t("state"), cell: (a) => <Badge tone={a.status === "PUBLISHED" ? "success" : "neutral"}>{tk(a.status)}</Badge> },
          { key: "votes", header: t("votes"), cell: (a) => t("votesValue", { up: a.helpfulCount, down: a.unhelpfulCount }) },
          {
            key: "actions",
            header: t("actions"),
            cell: (a) => (
              <SelectField
                label={t("moveTo", { title: a.title })}
                value=""
                onChange={(e) => e.target.value && change.mutate({ slug: a.slug, status: e.target.value as KbStatus })}
                options={[{ value: "", label: t("choose") }, ...KB_STATUSES.filter((s) => s !== a.status).map((s) => ({ value: s, label: tk(s) }))]}
              />
            ),
          },
        ]}
      />
    </>
  );
}

function CannedResponses() {
  const t = useTranslations("support.console");
  const c = useContainer();
  const q = useApiQuery([...KEY, "canned"], () => c.supportConsole.cannedResponses());
  return (
    <>
      <PageHeader title={t("sections.cannedResponses")} />
      <AsyncContent query={q}>
        {(list) => (
          <DataTable
            caption={t("sections.cannedResponses")}
            rows={list}
            rowKey={(r) => r.id}
            empty={t("none")}
            columns={[
              { key: "title", header: t("name"), cell: (r) => r.title },
              { key: "lang", header: t("language"), cell: (r) => r.language.toUpperCase() },
              { key: "body", header: t("text"), cell: (r) => r.body },
            ]}
          />
        )}
      </AsyncContent>
    </>
  );
}

function FeedbackQueue({ type, section }: { type: FeedbackType; section: ConsoleSection }) {
  const t = useTranslations("support.console");
  const tf = useTranslations("support.feedbackStatus");
  const tm = useTranslations("moduleTitles");
  const locale = useLocale();
  const c = useContainer();
  const [status, setStatus] = useState<FeedbackStatus | "">("");
  const key = [...KEY, "feedback", type, status];
  const paged = usePaged(key, (p) => c.supportConsole.feedback(p, { type, status }));
  const change = useApiMutation((v: { id: string; status: FeedbackStatus }) => c.supportConsole.setFeedbackStatus(v.id, v.status), [[...KEY, "feedback", type]]);
  return (
    <>
      <PageHeader title={t(`sections.${section}`)} />
      <div style={{ maxWidth: 280 }}>
        <SelectField label={t("state")} value={status} onChange={(e) => setStatus(e.target.value as FeedbackStatus | "")} options={[{ value: "", label: t("any") }, ...FEEDBACK_STATUSES.map((s) => ({ value: s, label: tf(s) }))]} />
      </div>
      <MutationError error={change.lastError} />
      <PagedTable
        caption={t(`sections.${section}`)}
        paged={paged}
        rowKey={(f) => f.id}
        empty={t("none")}
        columns={[
          { key: "title", header: t("articleTitle"), cell: (f) => f.title },
          { key: "module", header: t("module"), cell: (f) => (f.module && tm.has(f.module) ? `${f.module} — ${tm(f.module)}` : f.module || "—") },
          { key: "org", header: t("customer"), cell: (f) => f.organizationName || "—" },
          { key: "status", header: t("state"), cell: (f) => <Badge tone="info">{tf(f.status)}</Badge> },
          { key: "date", header: t("created"), cell: (f) => formatDateTime(f.createdAt, locale) },
          {
            key: "actions",
            header: t("actions"),
            cell: (f) => (
              <SelectField
                label={t("moveTo", { title: f.title })}
                value=""
                onChange={(e) => e.target.value && change.mutate({ id: f.id, status: e.target.value as FeedbackStatus })}
                options={[{ value: "", label: t("choose") }, ...FEEDBACK_STATUSES.filter((s) => s !== f.status).map((s) => ({ value: s, label: tf(s) }))]}
              />
            ),
          },
        ]}
      />
    </>
  );
}

function Complaints() {
  const t = useTranslations("support.console");
  const tt = useTranslations("support.complaintTypes");
  const locale = useLocale();
  const c = useContainer();
  const paged = usePaged([...KEY, "complaints"], (p) => c.supportConsole.complaints(p));
  return (
    <>
      <PageHeader title={t("sections.complaints")} description={t("complaintsIntro")} />
      <PagedTable
        caption={t("sections.complaints")}
        paged={paged}
        rowKey={(x) => x.id}
        empty={t("none")}
        columns={[
          { key: "ref", header: t("reference"), cell: (x) => x.reference },
          { key: "type", header: t("type"), cell: (x) => tt(x.type) },
          { key: "subject", header: t("subject"), cell: (x) => x.subject },
          { key: "org", header: t("customer"), cell: (x) => x.organizationName },
          { key: "status", header: t("state"), cell: (x) => <TicketStatusBadge ticket={x} /> },
          { key: "date", header: t("created"), cell: (x) => formatDateTime(x.createdAt, locale) },
        ]}
      />
    </>
  );
}

function CustomerSuccess() {
  const t = useTranslations("support.console");
  const th = useTranslations("support.health");
  const locale = useLocale();
  const c = useContainer();
  const paged = usePaged([...KEY, "success"], (p) => c.supportConsole.successAccounts(p));
  return (
    <>
      <PageHeader title={t("sections.customerSuccess")} description={t("successIntro")} />
      <PagedTable
        caption={t("sections.customerSuccess")}
        paged={paged}
        rowKey={(x) => x.organizationId}
        empty={t("none")}
        columns={[
          { key: "org", header: t("customer"), cell: (x) => x.organizationName },
          { key: "plan", header: t("plan"), cell: (x) => x.planName || "—" },
          { key: "health", header: t("health"), cell: (x) => <Badge tone={x.healthStatus === "CRITICAL" ? "danger" : x.healthStatus === "AT_RISK" ? "warning" : x.healthStatus === "HEALTHY" ? "success" : "neutral"}>{th(x.healthStatus)}</Badge> },
          { key: "onboarding", header: t("onboarding"), cell: (x) => (x.onboardingProgress === null ? t("notTracked") : `${x.onboardingProgress} %`) },
          { key: "open", header: t("openTickets"), numeric: true, cell: (x) => x.openTickets },
          { key: "contact", header: t("lastContact"), cell: (x) => formatDateTime(x.lastContactAt, locale) },
        ]}
      />
    </>
  );
}

const INCIDENT_STATES: IncidentStatus[] = ["INVESTIGATING", "IDENTIFIED", "MONITORING", "RESOLVED", "SCHEDULED"];
const COMPONENTS: IncidentComponent[] = ["PLATFORM", "API", "AUTHENTICATION", "PAYMENTS", "SYNC", "DOCUMENTS", "NOTIFICATIONS"];

function Incidents() {
  const t = useTranslations("support.console");
  const ts = useTranslations("status.incidents.state");
  const tc = useTranslations("status.incidents.component");
  const locale = useLocale();
  const c = useContainer();
  const p = usePlatform();
  const key = [...KEY, "incidents"];
  const q = useApiQuery(key, () => c.supportConsole.incidents());
  const blank = { id: undefined as string | undefined, title: "", status: "INVESTIGATING" as IncidentStatus, components: [] as IncidentComponent[], message: "" };
  const [form, setForm] = useState(blank);
  const save = useApiMutation(() => c.supportConsole.saveIncident(form), [key], () => setForm(blank));
  const fields = useFieldErrors(save.lastError);
  const edit = (i: Incident) => setForm({ id: i.id, title: i.title, status: i.status, components: [...i.components], message: i.message });
  const canEdit = canActOnTickets(p.subRole);
  return (
    <>
      <PageHeader title={t("sections.incidents")} description={t("incidentsIntro")} />
      <AsyncContent query={q}>
        {(list) => (
          <DataTable
            caption={t("sections.incidents")}
            rows={list}
            rowKey={(i) => i.id}
            empty={t("none")}
            columns={[
              { key: "title", header: t("articleTitle"), cell: (i) => i.title },
              { key: "status", header: t("state"), cell: (i) => <Badge tone={i.status === "RESOLVED" ? "success" : "warning"}>{ts(i.status)}</Badge> },
              { key: "components", header: t("components"), cell: (i) => i.components.map((x) => tc(x)).join(", ") },
              { key: "start", header: t("created"), cell: (i) => formatDateTime(i.scheduledFor ?? i.startedAt, locale) },
              ...(canEdit
                ? [
                    {
                      key: "edit",
                      header: t("actions"),
                      cell: (i: Incident) => (
                        <Button size="small" variant="secondary" onClick={() => edit(i)} aria-label={t("editFor", { title: i.title })}>
                          {t("edit")}
                        </Button>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </AsyncContent>
      {canEdit && (
        <Card title={form.id ? t("updateIncident") : t("newIncident")} style={{ marginTop: 16 }}>
          <p className="ce-small ce-muted">{t("incidentPublic")}</p>
          <form
            className="ce-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(undefined);
            }}
          >
            <TextField label={t("articleTitle")} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} error={fields.title} required />
            <SelectField label={t("state")} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as IncidentStatus })} options={INCIDENT_STATES.map((s) => ({ value: s, label: ts(s) }))} />
            <fieldset className="ce-field" aria-describedby={fields.components ? "incident-components-error" : undefined}>
              <legend>{t("components")}</legend>
              {COMPONENTS.map((x) => (
                <CheckboxField
                  key={x}
                  label={tc(x)}
                  checked={form.components.includes(x)}
                  onChange={(e) => setForm({ ...form, components: e.target.checked ? [...form.components, x] : form.components.filter((y) => y !== x) })}
                />
              ))}
              {fields.components && (
                <div id="incident-components-error" className="ce-field__error" role="alert">
                  {fields.components}
                </div>
              )}
            </fieldset>
            <TextAreaField label={t("publicMessage")} rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} error={fields.message} />
            <MutationError error={save.lastError} inlineFields={["title", "components", "message"]} />
            <div className="ce-row">
              <Button type="submit" busy={save.isPending}>
                {form.id ? t("saveUpdate") : t("publish")}
              </Button>
              {form.id && (
                <Button variant="ghost" onClick={() => setForm(blank)}>
                  {t("cancelEdit")}
                </Button>
              )}
            </div>
          </form>
        </Card>
      )}
    </>
  );
}

function Analytics() {
  const t = useTranslations("support.console");
  const tm = useTranslations("support.metrics");
  const c = useContainer();
  const q = useApiQuery([...KEY, "metrics"], () => c.supportConsole.metrics());
  return (
    <>
      <PageHeader title={t("sections.analytics")} description={t("analyticsIntro")} />
      <AsyncContent query={q}>
        {(list) => (
          <DataTable
            caption={t("sections.analytics")}
            rows={list}
            rowKey={(m) => m.key}
            columns={[
              { key: "key", header: t("metric"), cell: (m) => (tm.has(`keys.${m.key}`) ? tm(`keys.${m.key}`) : m.key) },
              { key: "value", header: t("value"), cell: (m) => <MetricValue m={m} /> },
            ]}
          />
        )}
      </AsyncContent>
    </>
  );
}

function Settings() {
  const t = useTranslations("support.console");
  return (
    <>
      <PageHeader title={t("sections.settings")} />
      <Alert tone="info">{t("settingsIntro")}</Alert>
      <ul style={{ marginTop: 16 }}>
        <li>
          <Link href={href("departments")}>{t("sections.departments")}</Link>
        </li>
        <li>
          <Link href={href("sla")}>{t("sections.sla")}</Link>
        </li>
        <li>
          <Link href={href("cannedResponses")}>{t("sections.cannedResponses")}</Link>
        </li>
      </ul>
    </>
  );
}

/** Ticket workspace: customer, SLA, public replies, internal notes (distinct), actions, history. */
function TicketWorkspace({ id }: { id: string }) {
  const t = useTranslations("support.workspace");
  const td = useTranslations("support.departments");
  const locale = useLocale();
  const c = useContainer();
  const p = usePlatform();
  const key = [...KEY, "ticket", id];
  const ticket = useApiQuery(key, () => c.supportConsole.ticket(id));
  const canAct = canActOnTickets(p.subRole);
  return (
    <AsyncContent query={ticket}>
      {(tk) => (
        <>
          <p className="ce-small">
            <Link href={href("tickets")}>{t("back")}</Link>
          </p>
          <PageHeader
            title={`${tk.reference} — ${tk.subject}`}
            actions={
              <div className="ce-row">
                <PriorityBadge priority={tk.priority} />
                <TicketStatusBadge ticket={tk} />
              </div>
            }
          />
          <div className="ce-grid" style={{ alignItems: "start" }}>
            <Card title={t("metadata")} headingLevel={2}>
              <DefinitionList
                items={[
                  [t("department"), td(tk.department)],
                  [t("module"), tk.module || "—"],
                  [t("channel"), t(`channels.${tk.channel}`)],
                  [t("agent"), tk.assigneeName || t("unassigned")],
                  [t("created"), formatDateTime(tk.createdAt, locale)],
                  [t("firstResponse"), tk.firstResponseAt ? formatDateTime(tk.firstResponseAt, locale) : <Sla key="fr" due={tk.firstResponseDue} done={null} />],
                  [t("resolutionDue"), <Sla key="rd" due={tk.resolutionDue} done={tk.resolvedAt} />],
                  [t("visibility"), tk.sharedWithOrganization ? t("shared") : t("private")],
                ]}
              />
            </Card>
            <CustomerPanel id={id} />
          </div>
          <PublicThread ticket={tk} canAct={canAct} invalidate={[key]} />
          <InternalNotes id={id} canAct={canAct} />
          {canAct && <TicketControls ticket={tk} invalidate={[key, [...KEY, "tickets"]]} />}
          <History id={id} />
        </>
      )}
    </AsyncContent>
  );
}

/** Only the fields support may see (support_services.md §15); anything else the API sends is dropped by the mapper. */
function CustomerPanel({ id }: { id: string }) {
  const t = useTranslations("support.workspace");
  const c = useContainer();
  const q = useApiQuery([...KEY, "customer", id], () => c.supportConsole.customer(id));
  const n = (v: number | null) => (v === null ? "—" : String(v));
  return (
    <Card title={t("customer")} headingLevel={2}>
      <AsyncContent query={q}>
        {(cu) => (
          <>
            <DefinitionList
              items={[
                [t("name"), cu.name],
                [t("email"), cu.email],
                [t("phone"), cu.phone || "—"],
                [t("language"), cu.language.toUpperCase() || "—"],
                [t("organization"), cu.organizationName || "—"],
                [t("role"), cu.role || "—"],
                [t("plan"), cu.planName || "—"],
                [t("subscription"), cu.subscriptionStatus || "—"],
                [t("tier"), cu.supportTier || "—"],
                [t("account"), cu.accountStatus || "—"],
                [t("devices"), n(cu.deviceCount)],
                [t("previous"), n(cu.previousTickets)],
              ]}
            />
            <p className="ce-small ce-muted">{t("limits")}</p>
          </>
        )}
      </AsyncContent>
    </Card>
  );
}

function PublicThread({ ticket, canAct, invalidate }: { ticket: Ticket; canAct: boolean; invalidate: unknown[][] }) {
  const t = useTranslations("support.workspace");
  const locale = useLocale();
  const c = useContainer();
  const key = [...KEY, "messages", ticket.id];
  const thread = useApiQuery(key, () => c.supportConsole.messages(ticket.id));
  const canned = useApiQuery([...KEY, "canned"], () => c.supportConsole.cannedResponses(), { enabled: canAct });
  const [body, setBody] = useState("");
  const send = useApiMutation(() => c.supportConsole.reply(ticket.id, body), [key, ...invalidate], () => setBody(""));
  const fields = useFieldErrors(send.lastError);
  return (
    <Card title={t("publicReplies")} style={{ marginTop: 16 }}>
      <AsyncContent query={thread}>
        {(msgs) => (
          <ol aria-label={t("publicReplies")} style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
            {msgs.map((m) => (
              <li key={m.id} className="ce-card" style={{ padding: 10 }}>
                <p className="ce-small ce-muted" style={{ margin: 0 }}>
                  {m.authorName} · {m.fromStaff ? t("staff") : t("customerLabel")} · {formatDateTime(m.createdAt, locale)}
                </p>
                <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{m.body}</p>
              </li>
            ))}
          </ol>
        )}
      </AsyncContent>
      {canAct && (
        <form
          className="ce-form"
          style={{ marginTop: 12 }}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate(undefined);
          }}
        >
          {(canned.data?.length ?? 0) > 0 && (
            <SelectField
              label={t("canned")}
              value=""
              onChange={(e) => {
                const r = canned.data?.find((x) => x.id === e.target.value);
                if (r) setBody(body ? `${body}\n\n${r.body}` : r.body);
              }}
              options={[{ value: "", label: t("cannedChoose") }, ...(canned.data ?? []).map((r) => ({ value: r.id, label: r.title }))]}
            />
          )}
          <TextAreaField label={t("reply")} rows={4} value={body} onChange={(e) => setBody(e.target.value)} error={fields.body} hint={t("replyHint")} />
          <MutationError error={send.lastError} inlineFields={["body"]} />
          <Button type="submit" busy={send.isPending}>
            {t("sendReply")}
          </Button>
        </form>
      )}
    </Card>
  );
}

function InternalNotes({ id, canAct }: { id: string; canAct: boolean }) {
  const t = useTranslations("support.workspace");
  const locale = useLocale();
  const c = useContainer();
  const key = [...KEY, "notes", id];
  const notes = useApiQuery(key, () => c.supportConsole.notes(id));
  const [body, setBody] = useState("");
  const add = useApiMutation(() => c.supportConsole.addNote(id, body), [key], () => setBody(""));
  const fields = useFieldErrors(add.lastError);
  return (
    <section className="ce-card" aria-labelledby="internal-notes" style={{ marginTop: 16, background: "var(--ce-surface-muted, #fff8e6)", borderStyle: "dashed" }}>
      <h2 id="internal-notes">{t("internalNotes")}</h2>
      <p className="ce-small">
        <Badge tone="warning">{t("internalBadge")}</Badge> {t("internalHint")}
      </p>
      <AsyncContent query={notes}>
        {(list) =>
          list.length === 0 ? (
            <p className="ce-muted">{t("noNotes")}</p>
          ) : (
            <ol aria-label={t("internalNotes")} style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
              {list.map((n) => (
                <li key={n.id}>
                  <p className="ce-small ce-muted" style={{ margin: 0 }}>
                    {n.authorName} · {formatDateTime(n.createdAt, locale)}
                  </p>
                  <p style={{ margin: "2px 0 0", whiteSpace: "pre-wrap" }}>{n.body}</p>
                </li>
              ))}
            </ol>
          )
        }
      </AsyncContent>
      {canAct && (
        <form
          className="ce-form"
          style={{ marginTop: 12 }}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate(undefined);
          }}
        >
          <TextAreaField label={t("note")} rows={3} value={body} onChange={(e) => setBody(e.target.value)} error={fields.body} />
          <MutationError error={add.lastError} inlineFields={["body"]} />
          <Button type="submit" variant="secondary" busy={add.isPending}>
            {t("addNote")}
          </Button>
        </form>
      )}
    </section>
  );
}

function TicketControls({ ticket, invalidate }: { ticket: Ticket; invalidate: unknown[][] }) {
  const t = useTranslations("support.workspace");
  const ts = useTranslations("support.status");
  const tp = useTranslations("support.priority");
  const te = useTranslations("support.escalations");
  const c = useContainer();
  const p = usePlatform();
  const agents = useApiQuery([...KEY, "agents"], () => c.supportConsole.agents());
  const next = staffTransitions(ticket.status);
  const [to, setTo] = useState<TicketStatus | "">("");
  const [note, setNote] = useState("");
  const [esc, setEsc] = useState({ type: "ENGINEERING" as EscalationType, reason: "" });
  const [access, setAccess] = useState({ reason: "", duration: "60" });
  const [accessSent, setAccessSent] = useState(false);
  const historyKey = [...KEY, "history", ticket.id];
  const transition = useApiMutation(() => c.supportConsole.transition(ticket, to as TicketStatus, note), [...invalidate, historyKey], () => {
    setTo("");
    setNote("");
  });
  const priority = useApiMutation((v: Priority) => c.supportConsole.setPriority(ticket.id, v), [...invalidate, historyKey]);
  const assign = useApiMutation((agent: string) => c.supportConsole.assign(ticket.id, agent), [...invalidate, historyKey]);
  const escalate = useApiMutation(() => c.supportConsole.escalate(ticket.id, esc.type, esc.reason), [...invalidate, historyKey], () => setEsc({ ...esc, reason: "" }));
  const requestAccess = useApiMutation(() => c.supportConsole.requestAccess(ticket.id, access.reason, Number(access.duration)), [], () => setAccessSent(true));
  const tf = useFieldErrors(transition.lastError);
  const ef = useFieldErrors(escalate.lastError);
  const af = useFieldErrors(requestAccess.lastError);
  return (
    <Card title={t("actions")} style={{ marginTop: 16 }}>
      <div className="ce-grid" style={{ alignItems: "start" }}>
        <form
          className="ce-form"
          noValidate
          aria-label={t("changeStatus")}
          onSubmit={(e) => {
            e.preventDefault();
            transition.mutate(undefined);
          }}
        >
          <SelectField label={t("changeStatus")} value={to} onChange={(e) => setTo(e.target.value as TicketStatus | "")} options={[{ value: "", label: t("choose") }, ...next.map((s) => ({ value: s, label: ts(s) }))]} error={tf.status} />
          <TextAreaField label={t("statusNote")} rows={2} value={note} onChange={(e) => setNote(e.target.value)} error={tf.note} hint={t("statusNoteHint")} />
          <MutationError error={transition.lastError} inlineFields={["status", "note"]} />
          <Button type="submit" busy={transition.isPending} disabled={!to}>
            {t("apply")}
          </Button>
        </form>
        <div className="ce-form">
          <SelectField label={t("priority")} value={ticket.priority} onChange={(e) => priority.mutate(e.target.value as Priority)} options={PRIORITIES.map((x) => ({ value: x, label: tp(x) }))} />
          <MutationError error={priority.lastError} />
          <SelectField
            label={t("assignTo")}
            value=""
            onChange={(e) => e.target.value && assign.mutate(e.target.value)}
            options={[{ value: "", label: t("choose") }, { value: p.userId, label: t("assignMe") }, ...(agents.data ?? []).filter((a) => a.id !== p.userId).map((a) => ({ value: a.id, label: a.name }))]}
          />
          <MutationError error={assign.lastError} />
        </div>
        <form
          className="ce-form"
          noValidate
          aria-label={t("escalate")}
          onSubmit={(e) => {
            e.preventDefault();
            escalate.mutate(undefined);
          }}
        >
          <SelectField label={t("escalationType")} value={esc.type} onChange={(e) => setEsc({ ...esc, type: e.target.value as EscalationType })} options={ESCALATIONS.map((x) => ({ value: x, label: te(x) }))} />
          <TextAreaField label={t("escalationReason")} rows={2} value={esc.reason} onChange={(e) => setEsc({ ...esc, reason: e.target.value })} error={ef.reason} />
          <MutationError error={escalate.lastError} inlineFields={["reason"]} />
          <Button type="submit" variant="secondary" busy={escalate.isPending}>
            {t("escalate")}
          </Button>
        </form>
        <form
          className="ce-form"
          noValidate
          aria-label={t("access")}
          onSubmit={(e) => {
            e.preventDefault();
            setAccessSent(false);
            requestAccess.mutate(undefined);
          }}
        >
          <p className="ce-small ce-muted" style={{ margin: 0 }}>
            {t("accessIntro")}
          </p>
          <TextAreaField label={t("accessReason")} rows={2} value={access.reason} onChange={(e) => setAccess({ ...access, reason: e.target.value })} error={af.reason} />
          <SelectField label={t("accessDuration")} value={access.duration} onChange={(e) => setAccess({ ...access, duration: e.target.value })} options={["30", "60", "120", "240"].map((m) => ({ value: m, label: t("minutesValue", { n: Number(m) }) }))} error={af.duration} />
          <MutationError error={requestAccess.lastError} inlineFields={["reason", "duration"]} />
          {accessSent && (
            <Alert tone="success" role="status">
              {t("accessSent")}
            </Alert>
          )}
          <Button type="submit" variant="secondary" busy={requestAccess.isPending}>
            {t("access")}
          </Button>
        </form>
      </div>
    </Card>
  );
}

function History({ id }: { id: string }) {
  const t = useTranslations("support.workspace");
  const ts = useTranslations("support.status");
  const locale = useLocale();
  const c = useContainer();
  const q = useApiQuery([...KEY, "history", id], () => c.supportConsole.history(id));
  return (
    <Card title={t("history")} style={{ marginTop: 16 }}>
      <AsyncContent query={q}>
        {(list) =>
          list.length === 0 ? (
            <p className="ce-muted">{t("noHistory")}</p>
          ) : (
            <ol style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
              {list.map((h) => (
                <li key={h.id}>
                  <span className="ce-small ce-muted">{formatDateTime(h.createdAt, locale)}</span> — {h.actorName} · {h.toStatus ? ts(h.toStatus) : h.kind.toLowerCase().replace(/_/g, " ")}
                  {h.note && <span className="ce-muted"> — {h.note}</span>}
                </li>
              ))}
            </ol>
          )
        }
      </AsyncContent>
    </Card>
  );
}
