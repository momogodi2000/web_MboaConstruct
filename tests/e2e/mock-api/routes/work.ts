/**
 * Sprints 20–21 — shared services (workflow engine inbox, global search, My Workspace calendar).
 * The backend operations are planned and not yet in docs/api/openapi.yml on develop: these routes
 * follow the shape used by src/infrastructure/api/planned.ts. Every list is filtered by what the
 * persona may read, so the e2e suite can assert that nothing leaks through results or counts.
 */
import { type Ctx, err, fieldErrors, ok, page, type Reply, route, type Route, type Session, versionConflict } from "../kit.ts";
import { ORG_SAWA, PROJECT_A, PROJECT_B, type Row, type World } from "../world.ts";
import { me, membership } from "./core.ts";

const day = 86_400_000;
const ago = (d: number) => new Date(Date.now() - d * day).toISOString();
const ahead = (d: number) => new Date(Date.now() + d * day).toISOString();
const dayAhead = (d: number) => {
  const x = new Date(Date.now() + d * day);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const PROJECTS: Record<string, { id: string; name: string }> = {
  [PROJECT_A]: { id: PROJECT_A, name: "Immeuble R+4 Bonapriso" },
  [PROJECT_B]: { id: PROJECT_B, name: "Pont de la Dibamba" },
};
const PEOPLE: Record<string, string> = { "u-cp": "Chantal Mbarga", "u-ing": "Inès Ngono", "u-doc": "Dorothée Ekambi", "u-tec": "Thierry Abena", "u-fin": "Fabrice Nkoulou", "u-ao": "Alain Owona" };

function rows(w: World, key: string, init: () => Row[]): Row[] {
  w.rows[key] ??= init();
  return w.rows[key]!;
}

/** The org the call is about; 403 when the persona is not a member. */
function orgOf(c: Ctx): { org: string; role: string; readOnly: boolean } | Reply {
  const org = c.query.get("organization") ?? (typeof c.body.organization === "string" ? c.body.organization : "");
  const m = membership(c.session!, org);
  if (!m) return err(403, "NOT_ORG_MEMBER", "You are not a member of this organization.");
  return { org, role: m.m.role, readOnly: m.org.readOnly };
}
const isReply = (x: unknown): x is Reply => typeof x === "object" && x !== null && "status" in x;

// ----- approval inbox -----

const approval = (id: string, kind: string, reference: string, title: string, project: string | null, requester: string, roles: string[], extra: Partial<Row> = {}): Row => ({
  id,
  organization: ORG_SAWA,
  kind,
  object_id: `${kind.toLowerCase()}-${id}`,
  reference,
  title,
  project: project ? PROJECTS[project] : null,
  requested_by: { id: requester, name: PEOPLE[requester] ?? requester },
  requested_at: ago(2),
  due_at: ahead(3),
  amount: null,
  currency: null,
  step: 1,
  steps: 1,
  step_name: "Validation",
  state: "PENDING",
  roles,
  version: 1,
  history: [{ step: 0, step_name: "Soumission", actor_name: PEOPLE[requester] ?? requester, decision: "SUBMITTED", comment: "", at: ago(2) }],
  ...extra,
});

const seedApprovals = (): Row[] => [
  approval("ap-1", "INVOICE", "FAC-2026-014", "Situation n°3 — gros œuvre", PROJECT_A, "u-ing", ["FIN", "CP"], { amount: "12500000.00", currency: "XAF", due_at: ago(1), step: 1, steps: 2, step_name: "Contrôle financier" }),
  approval("ap-2", "PURCHASE_ORDER", "BC-0042", "Acier HA12 — 18 tonnes", PROJECT_A, "u-cp", ["CP", "FIN"], { amount: "8100000.00", currency: "XAF", step: 2, steps: 2, step_name: "Direction" }),
  approval("ap-3", "DOCUMENT", "PLN-FER-12 rév. C", "Plan de ferraillage dalle R+2", PROJECT_B, "u-doc", ["CP", "DOC"], { due_at: ahead(2), step: 1, steps: 3, step_name: "Visa bureau d'études" }),
  approval("ap-4", "LEAVE_REQUEST", "CONGE-031", "Congé annuel — 5 jours", null, "u-tec", ["CP"], { due_at: ahead(5) }),
  approval("ap-5", "EXPENSE", "DEP-118", "Location groupe électrogène", PROJECT_B, "u-ing", ["FIN"], { amount: "450000.00", currency: "XAF", due_at: ahead(6) }),
  approval("ap-6", "DAILY_REPORT", "RJ-2026-11-28", "Rapport journalier du 28 novembre", PROJECT_A, "u-tec", ["CP"], {
    state: "APPROVED",
    requested_at: ago(8),
    due_at: ago(6),
    history: [
      { step: 0, step_name: "Soumission", actor_name: "Thierry Abena", decision: "SUBMITTED", comment: "", at: ago(8) },
      { step: 1, step_name: "Validation", actor_name: "Chantal Mbarga", decision: "APPROVE", comment: "", at: ago(7) },
    ],
  }),
];

function view(r: Row, s: Session, role: string, readOnly: boolean) {
  const self = (r.requested_by as { id: string }).id === me(s).id;
  const assigned = (r.roles as string[]).includes(role);
  const blocked = r.state !== "PENDING" ? "ALREADY_DECIDED" : self ? "SELF_APPROVAL" : readOnly ? "READ_ONLY" : assigned ? null : "NOT_ASSIGNED";
  const { roles: _roles, organization: _org, ...rest } = r;
  return { ...rest, can_decide: blocked === null, blocked_by: blocked };
}
/** Waiting on one of the persona's roles, or requested by the persona (shown as blocked). */
const visible = (r: Row, s: Session, org: string, role: string) => r.organization === org && ((r.roles as string[]).includes(role) || (r.requested_by as { id: string }).id === me(s).id);

const approvals: Route[] = [
  route("GET", "/api/v1/workflows/inbox/", (c) => {
    const o = orgOf(c);
    if (isReply(o)) return o;
    const state = c.query.get("state") ?? "PENDING";
    const kind = c.query.get("kind");
    const project = c.query.get("project");
    const items = rows(c.session!.world, "approvals", seedApprovals)
      .filter((r) => visible(r, c.session!, o.org, o.role))
      .filter((r) => (state === "PENDING" ? r.state === "PENDING" : r.state !== "PENDING"))
      .filter((r) => (!kind || r.kind === kind) && (!project || (r.project as { id: string } | null)?.id === project))
      .map((r) => view(r, c.session!, o.role, o.readOnly));
    return page(items, c.query);
  }),
  route("GET", "/api/v1/workflows/inbox/{id}/", (c) => {
    const o = orgOf(c);
    if (isReply(o)) return o;
    const r = rows(c.session!.world, "approvals", seedApprovals).find((x) => x.id === c.params.id && visible(x, c.session!, o.org, o.role));
    return r ? ok(view(r, c.session!, o.role, o.readOnly)) : err(404, "NOT_FOUND", "Not found.");
  }),
  route("POST", "/api/v1/workflows/inbox/{id}/decision/", (c) => {
    const o = orgOf(c);
    if (isReply(o)) return o;
    const r = rows(c.session!.world, "approvals", seedApprovals).find((x) => x.id === c.params.id && visible(x, c.session!, o.org, o.role));
    if (!r) return err(404, "NOT_FOUND", "Not found.");
    const v = view(r, c.session!, o.role, o.readOnly);
    if (v.blocked_by === "SELF_APPROVAL") return err(403, "SELF_APPROVAL", "You cannot approve your own request.");
    if (v.blocked_by === "READ_ONLY") return err(403, "ORGANIZATION_READ_ONLY", "The organization is read-only.");
    if (v.blocked_by) return err(403, "PERMISSION_DENIED", "This step is not assigned to you.");
    if (Number(c.body.version) !== r.version) return versionConflict(r.version as number);
    const decision = String(c.body.decision ?? "");
    if (!["APPROVE", "REJECT", "RETURN"].includes(decision)) return fieldErrors({ decision: "Choix invalide." });
    const comment = typeof c.body.comment === "string" ? c.body.comment.trim() : "";
    if (decision !== "APPROVE" && comment.length < 5) return fieldErrors({ comment: "Indiquez le motif (5 caractères minimum)." });
    const p = me(c.session!);
    const history = [...(r.history as Row[]), { step: r.step, step_name: r.step_name, actor_name: `${p.first_name} ${p.last_name}`, decision, comment, at: new Date().toISOString() }];
    // Multi-step: approval moves to the next step (assigned elsewhere); the last one closes the item.
    if (decision === "APPROVE" && (r.step as number) < (r.steps as number)) {
      Object.assign(r, { step: (r.step as number) + 1, step_name: "Direction", roles: ["AO"], history, version: (r.version as number) + 1 });
    } else {
      Object.assign(r, { state: decision === "APPROVE" ? "APPROVED" : decision === "REJECT" ? "REJECTED" : "RETURNED", history, version: (r.version as number) + 1 });
    }
    return ok(view(r, c.session!, o.role, o.readOnly));
  }),
];

// ----- global search (permission-aware: the persona's role decides which types it may read) -----

interface Doc {
  type: string;
  id: string;
  title: string;
  snippet: string;
  project: string | null;
  roles: string[];
}
const ALL = ["CP", "AO", "ING", "FIN", "DOC", "TEC"];
const INDEX: Doc[] = [
  { type: "PROJECT", id: PROJECT_A, title: "Immeuble R+4 Bonapriso", snippet: "Construction d'un immeuble R+4 à Bonapriso, Douala : gros œuvre en cours.", project: PROJECT_A, roles: ALL },
  { type: "PROJECT", id: PROJECT_B, title: "Pont de la Dibamba", snippet: "Ouvrage d'art sur la Dibamba : études et préparation du chantier.", project: PROJECT_B, roles: ALL },
  { type: "TASK", id: "task-1", title: "Coulage dalle R+2", snippet: "Coulage de la dalle du deuxième étage, béton C25/30.", project: PROJECT_A, roles: ["CP", "ING", "TEC"] },
  { type: "DOCUMENT", id: "doc-1", title: "Plan de ferraillage FER-12 rév. C", snippet: "Ferraillage de la dalle R+2 : armatures HA12 et HA10.", project: PROJECT_A, roles: ["CP", "ING", "DOC", "TEC"] },
  { type: "INVOICE", id: "inv-14", title: "FAC-2026-014 — situation n°3", snippet: "Facture de la situation n°3 du gros œuvre, dalle R+2 comprise.", project: PROJECT_A, roles: ["CP", "FIN"] },
  { type: "PURCHASE_ORDER", id: "po-42", title: "BC-0042 — acier HA12", snippet: "Commande de 18 tonnes d'acier HA12 pour la dalle R+2.", project: PROJECT_A, roles: ["CP", "FIN"] },
  { type: "NON_CONFORMITY", id: "nc-7", title: "NC-007 — enrobage insuffisant", snippet: "Enrobage des armatures de la dalle R+2 inférieur à 3 cm.", project: PROJECT_A, roles: ["CP", "ING"] },
  { type: "SUPPLIER", id: "sup-3", title: "Aciéries du Littoral", snippet: "Fournisseur d'acier à béton (HA8 à HA32), Douala.", project: null, roles: ["CP", "FIN"] },
];

const search: Route[] = [
  route("GET", "/api/v1/search/", (c) => {
    const o = orgOf(c);
    if (isReply(o)) return o;
    const q = (c.query.get("q") ?? "").trim();
    if (q.length < 2) return fieldErrors({ q: "Au moins 2 caractères." });
    const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const terms = fold(q).split(/\s+/);
    const type = c.query.get("type");
    const project = c.query.get("project");
    const hits = (o.org === ORG_SAWA ? INDEX : [])
      .filter((d) => d.roles.includes(o.role))
      .filter((d) => (!type || d.type === type) && (!project || d.project === project))
      .filter((d) => terms.every((t) => fold(`${d.title} ${d.snippet}`).includes(t)))
      .map((d) => ({ type: d.type, id: d.id, title: d.title, snippet: d.snippet, project: d.project ? PROJECTS[d.project] : null, updated_at: ago(1) }));
    return page(hits, c.query);
  }),
];

// ----- My Workspace calendar -----

const seedEvents = (): Row[] => [
  { id: "ev-1", kind: "TASK", title: "Coulage dalle R+2", start: dayAhead(2), end: dayAhead(3), all_day: true, project: PROJECTS[PROJECT_A], location: "Bonapriso", roles: ["CP", "ING", "TEC"] },
  { id: "ev-2", kind: "INSPECTION", title: "Réception des armatures", start: `${dayAhead(1)}T09:00:00+01:00`, end: `${dayAhead(1)}T10:30:00+01:00`, all_day: false, project: PROJECTS[PROJECT_A], location: "Bonapriso", roles: ["CP", "ING"] },
  { id: "ev-3", kind: "MILESTONE", title: "Fin des études d'exécution", start: dayAhead(9), end: null, all_day: true, project: PROJECTS[PROJECT_B], location: null, roles: ALL },
  { id: "ev-4", kind: "MEETING", title: "Réunion de chantier hebdomadaire", start: `${dayAhead(0)}T15:00:00+01:00`, end: `${dayAhead(0)}T16:00:00+01:00`, all_day: false, project: PROJECTS[PROJECT_A], location: "Base vie", roles: ALL },
  { id: "ev-5", kind: "INVOICE_DUE", title: "Échéance FAC-2026-014", start: dayAhead(4), end: null, all_day: true, project: PROJECTS[PROJECT_A], location: null, roles: ["CP", "FIN"] },
  { id: "ev-6", kind: "LEAVE", title: "Congé — Thierry Abena", start: dayAhead(12), end: dayAhead(16), all_day: true, project: null, location: null, roles: ["CP"] },
];

const calendar: Route[] = [
  route("GET", "/api/v1/my-workspace/calendar/", (c) => {
    const o = orgOf(c);
    if (isReply(o)) return o;
    const from = c.query.get("from") ?? "";
    const to = c.query.get("to") ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return fieldErrors({ from: "Période invalide." });
    const kinds = (c.query.get("kind") ?? "").split(",").filter(Boolean);
    const project = c.query.get("project");
    const items = (o.org === ORG_SAWA ? rows(c.session!.world, "calendar", seedEvents) : [])
      .filter((e) => (e.roles as string[]).includes(o.role))
      .filter((e) => (!kinds.length || kinds.includes(e.kind as string)) && (!project || (e.project as { id: string } | null)?.id === project))
      .filter((e) => String(e.start).slice(0, 10) <= to && String(e.end ?? e.start).slice(0, 10) >= from)
      .map(({ roles: _r, ...e }) => e);
    return ok(items);
  }),
];

export const workRoutes: Route[] = [...approvals, ...search, ...calendar];
