/**
 * Phase E endpoints: tasks, daily reports, incidents, non-conformities, project finance follow-up,
 * expenses and document approval circuits for internal roles (CP, ING, FIN, DOC, TEC).
 * Rules follow apps/projects, apps/field_operations, apps/quality, apps/finance and apps/documents.
 */
import { type Ctx, err, fieldErrors, newId, nowIso, ok, page, type Reply, route, type Route, type Session } from "../kit.ts";
import { ORG_SAWA, PROJECT_A, PROJECT_B, type Row, type World } from "../world.ts";
import { audit } from "./admin.ts";
import { me } from "./core.ts";
import { bump, documents, feature, ifMatchCheck, roleIn, rows } from "./portal.ts";

const GUESTS = new Set(["CLI", "FOU", "STR"]);
const prm = (c: Ctx, k: string): string => c.params[k] ?? "";
const s = (c: Ctx, k: string) => (typeof c.body[k] === "string" ? (c.body[k] as string) : "");
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const bad = (message: string): Reply => ({ status: 400, body: { errors: [{ code: "INVALID", message, field: null }] } });

/** Number of generated tasks on PROJECT_B, the large-schedule fixture used by the performance budget. */
export const LARGE_PROJECT_TASKS = 500;

const TASK_NAMES = ["Implantation", "Terrassement", "Fondations", "Coffrage", "Ferraillage", "Coulage", "Décoffrage", "Maçonnerie", "Étanchéité", "Réseaux"];
const STATUSES = ["todo", "in_progress", "review", "done"] as const;

function task(id: string, project: string, name: string, status: string, start: number, end: number, assignee: [string, string] | null, priority = "medium"): Row {
  return {
    id,
    project,
    name,
    description: "",
    status,
    priority,
    planned_start: day(start),
    planned_end: day(end),
    actual_start: null,
    actual_end: null,
    estimated_hours: null,
    actual_hours: null,
    completion_percent: status === "done" ? "100.00" : status === "todo" ? "0.00" : "40.00",
    position: 0,
    bim_element_id: "",
    milestone: null,
    parent_task: null,
    assigned_to: assignee?.[0] ?? null,
    assigned_to_name: assignee?.[1] ?? "",
    assigned_to_email: "",
    subtasks_count: 0,
    created_at: "2026-11-01T08:00:00Z",
    updated_at: "2026-12-01T08:00:00Z",
  };
}

const TEC: [string, string] = ["u-tec", "Thierry Abena"];
const ING: [string, string] = ["u-ing", "Inès Ngono"];

export const tasks = (w: World) =>
  rows(w, "tasks", () => [
    task("tk-1", PROJECT_A, "Coulage dalle R+2", "in_progress", -3, 2, TEC, "high"),
    task("tk-2", PROJECT_A, "Ferraillage poteaux R+3", "todo", 2, 6, TEC),
    task("tk-3", PROJECT_A, "Contrôle armatures R+2", "review", -2, 0, ING, "high"),
    task("tk-4", PROJECT_A, "Réseaux EU/EV sous-sol", "done", -20, -12, TEC),
    task("tk-5", PROJECT_A, "Étanchéité toiture-terrasse", "todo", 25, 32, null, "low"),
    ...Array.from({ length: LARGE_PROJECT_TASKS }, (_, i) =>
      task(
        `tb-${String(i + 1).padStart(3, "0")}`,
        PROJECT_B,
        `${TASK_NAMES[i % TASK_NAMES.length]} — pile P${Math.floor(i / TASK_NAMES.length) + 1}`,
        STATUSES[i % STATUSES.length]!,
        -60 + Math.floor(i / 4),
        -50 + Math.floor(i / 4),
        i % 3 === 0 ? TEC : i % 3 === 1 ? ING : null,
      ),
    ),
  ]);

const members = (w: World) =>
  rows(w, "project-members", () =>
    [
      ["u-cp", "PROJECT_MANAGER"],
      ["u-ing", "ENGINEER"],
      ["u-fin", "FINANCIER"],
      ["u-doc", "DOCUMENT_CONTROLLER"],
      ["u-tec", "FIELD_TECHNICIAN"],
    ].flatMap(([user, role]) =>
      [PROJECT_A, PROJECT_B].map((project) => {
        const p = w.people.find((x) => x.id === user)!;
        return { id: `pm-${user}-${project.slice(-1)}`, project, user, user_email: p.email, user_name: `${p.first_name} ${p.last_name}`, role, is_active: true, joined_at: "2026-09-01T08:00:00Z", version: 1 };
      }),
    ),
  );

const reports = (w: World) =>
  rows(w, "daily-reports", () => [
    report("rj-1", "RJ-2026-118", day(-2), "APPROVED", "CLEAR"),
    report("rj-2", "RJ-2026-119", day(-1), "SUBMITTED", "RAINY"),
    report("rj-3", "RJ-2026-120", day(0), "DRAFT", "CLOUDY"),
  ]);

function report(id: string, number: string, date: string, status: string, weather: string): Row {
  return { id, project: PROJECT_A, organization: ORG_SAWA, report_number: number, report_date: date, status, weather_condition: weather, works_summary: "Coulage et ferraillage.", problems_encountered: "", rejection_reason: "", created_by: "u-tec", created_at: nowIso(), updated_at: nowIso() };
}

const incidents = (w: World) =>
  rows(w, "incidents", () => [
    { id: "inc-1", project: PROJECT_A, organization: ORG_SAWA, incident_date: day(-5), incident_type: "near_miss", severity: "MEDIUM", description: "Chute d'un étai depuis le R+2, zone balisée.", immediate_actions: "Zone sécurisée, étais contrôlés.", is_resolved: true, resolution_notes: "", reported_by: "u-tec", created_at: nowIso(), updated_at: nowIso() },
  ]);

const ncs = (w: World) =>
  rows(w, "non-conformities", () => [
    nc("nc-1", "NC-2026-007", "Enrobage insuffisant poutre B4", "MAJOR", [{ id: "ca-1", description: "Reprise au mortier de réparation", status: "PENDING", due_date: day(4) }]),
    nc("nc-2", "NC-2026-006", "Réservation gaine oubliée R+1", "MINOR", [{ id: "ca-2", description: "Carottage validé par le BET", status: "COMPLETED", due_date: day(-1) }]),
  ]);

function nc(id: string, number: string, title: string, severity: string, actions: Row[]): Row {
  return {
    id,
    project: PROJECT_A,
    organization: ORG_SAWA,
    nc_number: number,
    title,
    description: title,
    severity,
    status: "open",
    location_in_site: "Bâtiment A",
    root_cause: "",
    deadline: day(7),
    closed_at: null,
    inspection: null,
    assigned_to: null,
    reported_by: "u-ing",
    corrective_actions: actions.map((a) => ({ created_at: nowIso(), updated_at: nowIso(), completed_at: null, verification_notes: "", non_conformity: id, responsible: null, ...a })),
    created_at: nowIso(),
    updated_at: nowIso(),
  };
}

const expenses = (w: World) =>
  rows(w, "expenses", () => [
    expense("ex-1", "Location grue mobile (3 jours)", "1350000.00", "Location matériel", "pending", "Cameroun Levage SARL"),
    expense("ex-2", "Carburant groupe électrogène", "185000.00", "Carburant", "approved", "Tradex Bonapriso"),
    expense("ex-3", "Gardiennage décembre", "240000.00", "Sécurité", "pending", "Sécuricam"),
  ]);

function expense(id: string, description: string, amount: string, category: string, status: string, payee: string): Row {
  return { id, description, amount, currency: "XAF", category, expense_date: day(-3), receipt_reference: "", is_informal: false, payee_name: payee, payment_channel: "BANK", status, approved_at: null, approved_by: null, created_by: "u-cp", project: PROJECT_A, organization: ORG_SAWA, budget_line: null, supplier: null, created_at: nowIso(), updated_at: nowIso() };
}

const workflows = (w: World) => rows(w, "workflows", () => []);

function project(sess: Session, id: string) {
  const p = sess.world.projects.find((x) => x.id === id);
  if (!p) return null;
  const role = roleIn(sess, p.org);
  return role ? { p, role } : null;
}

/** IsProjectMember: organization members; guests only on the projects shared with them (project A). */
function scoped(c: Ctx): { p: World["projects"][number]; role: string } | Reply {
  const r = project(c.session!, prm(c, "project_pk") || prm(c, "project_id"));
  if (!r || (GUESTS.has(r.role) && r.p.id !== PROJECT_A)) return err(404, "NOT_FOUND", "Not found.");
  return r;
}
const isReply = (x: unknown): x is Reply => typeof x === "object" && x !== null && "status" in x && typeof (x as Reply).status === "number" && !("p" in x);

const inProject = <T extends Row>(list: T[], projectId: string) => list.filter((r) => r.project === projectId);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const operationsRoutes: Route[] = [
  // ----- members and tasks (M3) -----
  route("GET", "/api/v1/projects/{project_pk}/members/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    return page(inProject(members(c.session!.world), r.p.id), c.query);
  }),
  route("GET", "/api/v1/projects/{project_pk}/tasks/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    const statuses = c.query.getAll("status");
    const q = (c.query.get("search") ?? "").toLowerCase();
    const list = inProject(tasks(c.session!.world), r.p.id).filter((t) => (!statuses.length || statuses.includes(String(t.status))) && (!q || String(t.name).toLowerCase().includes(q)));
    return page(
      list.sort((a, b) => String(a.planned_start).localeCompare(String(b.planned_start))),
      c.query,
    );
  }),
  route("POST", "/api/v1/projects/{project_pk}/tasks/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    if (!s(c, "name").trim()) return fieldErrors({ name: "Ce champ est obligatoire." });
    const assignee = c.session!.world.people.find((p) => p.id === c.body.assigned_to);
    const row = task(newId("tk"), r.p.id, s(c, "name"), "todo", 0, 0, assignee ? [assignee.id, `${assignee.first_name} ${assignee.last_name}`] : null, s(c, "priority") || "medium");
    Object.assign(row, { planned_start: c.body.planned_start ?? null, planned_end: c.body.planned_end ?? null, updated_at: nowIso() });
    tasks(c.session!.world).unshift(row);
    const { assigned_to_name: _n, assigned_to_email: _e, subtasks_count: _c, project: _p, ...created } = row;
    return ok(created, 201);
  }),
  route("POST", "/api/v1/projects/{project_pk}/tasks/{id}/update_status/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    const t = inProject(tasks(c.session!.world), r.p.id).find((x) => x.id === prm(c, "id"));
    if (!t) return err(404, "NOT_FOUND", "Not found.");
    if (!["todo", "in_progress", "review", "done", "cancelled"].includes(s(c, "status"))) return fieldErrors({ status: `"${s(c, "status")}" is not a valid choice.` });
    Object.assign(t, { status: s(c, "status"), updated_at: nowIso(), completion_percent: s(c, "status") === "done" ? "100.00" : t.completion_percent });
    return ok({ status: "Task status updated" });
  }),

  // ----- daily reports (M4-01) -----
  route("GET", "/api/v1/projects/{project_pk}/reports/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    const list = inProject(reports(c.session!.world), r.p.id).sort((a, b) => String(b.report_date).localeCompare(String(a.report_date)));
    return page(list.map(({ id, report_date, report_number, status, weather_condition }) => ({ id, report_date, report_number, status, weather_condition })), c.query);
  }),
  route("POST", "/api/v1/projects/{project_pk}/reports/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    const denial = feature(c.session!, r.p.org, "M4-01", true);
    if (denial) return denial;
    if (!DATE.test(s(c, "report_date"))) return fieldErrors({ report_date: "Date invalide." });
    if (inProject(reports(c.session!.world), r.p.id).some((x) => x.report_date === s(c, "report_date"))) return fieldErrors({ report_date: "Un rapport existe déjà pour cette date." });
    const n = reports(c.session!.world).length + 118;
    const row = { ...report(newId("rj"), `RJ-2026-${n}`, s(c, "report_date"), "DRAFT", s(c, "weather_condition") || "CLEAR"), project: r.p.id, works_summary: s(c, "works_summary"), problems_encountered: s(c, "problems_encountered"), created_by: me(c.session!).id };
    reports(c.session!.world).unshift(row);
    // The create serializer echoes the input fields only (no id/status in the contract): the mock returns the full row.
    return ok(row, 201);
  }),
  ...(["submit", "approve", "reject"] as const).map((action) =>
    route("POST", `/api/v1/projects/{project_pk}/reports/{id}/${action}/`, (c) => {
      const r = scoped(c);
      if (isReply(r)) return r;
      const rep = inProject(reports(c.session!.world), r.p.id).find((x) => x.id === prm(c, "id"));
      if (!rep) return err(404, "NOT_FOUND", "Not found.");
      if (action === "submit") {
        if (rep.status === "APPROVED") return bad("Cannot submit an already approved report.");
        Object.assign(rep, { status: "SUBMITTED", submitted_at: nowIso(), submitted_by: me(c.session!).id });
      } else {
        if (rep.status !== "SUBMITTED") return bad("Only a submitted report can be reviewed.");
        Object.assign(rep, action === "approve" ? { status: "APPROVED", approved_at: nowIso(), approved_by: me(c.session!).id } : { status: "REJECTED", rejection_reason: s(c, "reason") });
      }
      audit(c.session!, `daily_report.${action}`, r.p.org, "daily_report", rep.id);
      return ok({ ...rep, updated_at: nowIso() });
    }),
  ),

  // ----- incidents (M4-17) -----
  route("GET", "/api/v1/projects/{project_pk}/incidents/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    return page(inProject(incidents(c.session!.world), r.p.id), c.query);
  }),
  route("POST", "/api/v1/projects/{project_pk}/incidents/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    const denial = feature(c.session!, r.p.org, "M4-17", true);
    if (denial) return denial;
    if (!s(c, "description").trim()) return fieldErrors({ description: "Ce champ est obligatoire." });
    const row = { id: newId("inc"), project: r.p.id, organization: r.p.org, incident_date: s(c, "incident_date"), incident_type: s(c, "incident_type") || "other", severity: s(c, "severity") || "LOW", description: s(c, "description"), immediate_actions: s(c, "immediate_actions"), is_resolved: false, resolution_notes: "", reported_by: me(c.session!).id, created_at: nowIso(), updated_at: nowIso() };
    incidents(c.session!.world).unshift(row);
    return ok(row, 201);
  }),

  // ----- non-conformities (M4-13) -----
  route("GET", "/api/v1/projects/{project_pk}/non-conformities/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    return page(inProject(ncs(c.session!.world), r.p.id), c.query);
  }),
  route("POST", "/api/v1/projects/{project_pk}/non-conformities/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    const denial = feature(c.session!, r.p.org, "M4-13", true);
    if (denial) return denial;
    if (!s(c, "title").trim()) return fieldErrors({ title: "Ce champ est obligatoire." });
    const list = ncs(c.session!.world);
    const row = { ...nc(newId("nc"), `NC-2026-${String(list.length + 6).padStart(3, "0")}`, s(c, "title"), s(c, "severity") || "MINOR", []), project: r.p.id, description: s(c, "description"), location_in_site: s(c, "location_in_site"), reported_by: me(c.session!).id };
    list.unshift(row);
    return ok(row, 201);
  }),
  route("POST", "/api/v1/projects/{project_pk}/non-conformities/{id}/corrective-actions/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    const n = inProject(ncs(c.session!.world), r.p.id).find((x) => x.id === prm(c, "id"));
    if (!n) return err(404, "NOT_FOUND", "Not found.");
    const ca = { id: newId("ca"), description: s(c, "description"), due_date: c.body.due_date ?? null, status: "PENDING", completed_at: null, verification_notes: "", non_conformity: n.id, responsible: null, created_at: nowIso(), updated_at: nowIso() };
    (n.corrective_actions as Row[]).push(ca);
    if (n.status === "open") n.status = "in_progress";
    return ok({ id: ca.id, status: ca.status }, 201);
  }),
  route("POST", "/api/v1/projects/{project_pk}/non-conformities/{id}/resolve/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    const n = inProject(ncs(c.session!.world), r.p.id).find((x) => x.id === prm(c, "id"));
    if (!n) return err(404, "NOT_FOUND", "Not found.");
    if ((n.corrective_actions as Row[]).some((a) => !["COMPLETED", "VERIFIED"].includes(String(a.status)))) return { status: 400, body: { error: "All corrective actions must be completed/verified before resolving." } };
    Object.assign(n, { status: "resolved", updated_at: nowIso() });
    return ok(n);
  }),

  // ----- project finance follow-up (M6-10, M6-04) and expenses (M6-12) -----
  route("GET", "/api/v1/projects/{project_id}/budget/status/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    const denial = feature(c.session!, r.p.org, "M6-10", false);
    if (denial) return denial;
    return r.p.id === PROJECT_A
      ? ok({ total_budget: "850000000.00", committed: "610000000.00", actual: "702500000.00", remaining: "147500000.00" })
      : ok({ total_budget: "0.00", committed: "0.00", actual: "0.00", remaining: "0.00" });
  }),
  route("GET", "/api/v1/projects/{project_id}/finance/summary/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    return feature(c.session!, r.p.org, "M6-10", false) ?? ok({ invoiced: "7300000.00", paid: "1000000.00", outstanding: "6300000.00", expenses_by_category: { Carburant: "185000.00" } });
  }),
  route("GET", "/api/v1/projects/{project_id}/finance/retention/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    return feature(c.session!, r.p.org, "M6-04", false) ?? ok({ total_withheld: "150000.00", released: "0.00", outstanding: "150000.00" });
  }),
  route("GET", "/api/v1/expenses/", (c) => {
    const sess = c.session!;
    const projectId = c.query.get("project") ?? "";
    const pr = project(sess, projectId);
    if (!pr) return page([], c.query);
    const denial = feature(sess, pr.p.org, "M6-12", false);
    if (denial) return denial;
    const status = c.query.get("status");
    return page(inProject(expenses(sess.world), projectId).filter((e) => !status || e.status === status), c.query);
  }),
  route("POST", "/api/v1/expenses/{id}/approve/", (c) => {
    const sess = c.session!;
    const e = expenses(sess.world).find((x) => x.id === prm(c, "id") && roleIn(sess, String(x.organization)));
    if (!e) return err(404, "NOT_FOUND", "Not found.");
    const denial = feature(sess, String(e.organization), "M6-12", true);
    if (denial) return denial;
    if (e.status !== "pending") return bad("Only a pending expense can be approved.");
    Object.assign(e, { status: "approved", approved_at: nowIso(), approved_by: me(sess).id, updated_at: nowIso() });
    return ok(e);
  }),

  // ----- document approval circuits (M5-05 / M5-06), steps under If-Match -----
  route("POST", "/api/v1/{doc_id}/workflow/", (c) => {
    const sess = c.session!;
    const d = documents(sess.world).find((x) => x.id === prm(c, "doc_id") && roleIn(sess, String(x.organization)));
    if (!d) return err(404, "NOT_FOUND", "Not found.");
    const steps = Array.isArray(c.body.steps) ? (c.body.steps as Record<string, unknown>[]) : [];
    if (!steps.length) return fieldErrors({ steps: "Indiquez au moins un approbateur." });
    const wf = {
      id: newId("wf"),
      document: d.id,
      organization: d.organization,
      title: `Approval for ${String(d.title)}`,
      status: "ACTIVE",
      created_by: me(sess).id,
      created_at: nowIso(),
      version: 1,
      steps: steps.map((st) => {
        const p = sess.world.people.find((x) => x.id === st.approver_id);
        return { id: newId("st"), step_number: Number(st.step_number), approver: String(st.approver_id), approver_email: p?.email ?? "", status: "PENDING", reviewed_at: null, comments: "", version: 1 };
      }),
    };
    workflows(sess.world).unshift(wf);
    Object.assign(d, { status: "REVIEW", updated_at: nowIso() });
    audit(sess, "approval_workflow.started", String(d.organization), "ApprovalWorkflow", wf.id);
    return ok(wf, 201);
  }),
  route("POST", "/api/v1/steps/{step_id}/review/", (c) => {
    const sess = c.session!;
    const user = me(sess).id;
    const wf = workflows(sess.world).find((w) => (w.steps as Row[]).some((st) => st.id === prm(c, "step_id")));
    const step = (wf?.steps as Row[] | undefined)?.find((st) => st.id === prm(c, "step_id") && st.approver === user);
    if (!wf || !step) return err(404, "NOT_FOUND", "Not found.");
    const pre = ifMatchCheck(c, step);
    if (pre) return pre;
    if (step.status !== "PENDING") return bad("Step is already processed.");
    const decision = s(c, "decision");
    if (!["approved", "rejected"].includes(decision)) return { status: 400, body: { detail: "Decision must be 'approved' or 'rejected'." } };
    bump(step, { status: decision === "approved" ? "APPROVED" : "REJECTED", comments: s(c, "comments"), reviewed_at: nowIso() });
    const d = documents(sess.world).find((x) => x.id === wf.document);
    if (decision === "rejected") {
      Object.assign(wf, { status: "CANCELLED" });
      if (d) d.status = "DRAFT";
    } else if (!(wf.steps as Row[]).some((st) => st.status === "PENDING")) {
      Object.assign(wf, { status: "COMPLETED" });
      if (d) d.status = "APPROVED";
    }
    return ok(step);
  }),
];
