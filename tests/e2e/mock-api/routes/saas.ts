/**
 * Sprint 24 — Super Admin SaaS operations: CRM (SALES sub-role), financial metrics, feature flags
 * with release stages. All planned: same shapes as src/infrastructure/api/planned.ts.
 */
import { type Ctx, denied, err, fieldErrors, newId, nowIso, ok, page, type Reply, route, type Route, versionConflict } from "../kit.ts";
import { ORG_SAWA, type Row, type World } from "../world.ts";
import { me } from "./core.ts";

const rows = (w: World, key: string, init: () => Row[]): Row[] => (w.rows[key] ??= init());

/** Sub-roles allowed per area; platform_owner sees everything. */
const AREAS: Record<string, readonly string[]> = {
  crm: ["platform_owner", "sales"],
  metrics: ["platform_owner", "finance_manager", "analyst"],
  flags: ["platform_owner", "release_manager"],
};

function staff(c: Ctx, area: string): Reply | null {
  const role = me(c.session!).platform_role;
  if (!role) return denied("PERMISSION_DENIED", "Platform administrator access is required.");
  return AREAS[area]!.includes(role) ? null : denied("PERMISSION_DENIED", "Your platform role does not permit this operation.");
}

const leads = (w: World) =>
  rows(w, "saas:leads", () => [
    { id: "ld-1", company: "Groupe Ndjock BTP", contact_name: "Paul Ndjock", email: "p.ndjock@ndjock-btp.cm", phone: "+237699112233", country: "CM", source: "Salon Promote 2026", stage: "DEMO", marketing_consent: true, consent_recorded_at: "2026-11-02T10:00:00Z", owner: { id: "u-sales", name: "Solange Atangana" }, organization: null, notes: "Démonstration du module chantier prévue.", updated_at: "2026-12-01T09:00:00Z", version: 3 },
    { id: "ld-2", company: "Dakar Bâtiment SA", contact_name: "Awa Diop", email: "awa.diop@dakarbat.sn", phone: "", country: "SN", source: "Site web", stage: "NEW", marketing_consent: false, consent_recorded_at: null, owner: null, organization: null, notes: "", updated_at: "2026-12-04T15:30:00Z", version: 1 },
    { id: "ld-3", company: "BTP Sawa SARL", contact_name: "Alain Owona", email: "ao@demo.cm", phone: "", country: "CM", source: "Recommandation", stage: "WON", marketing_consent: false, consent_recorded_at: null, owner: { id: "u-sales", name: "Solange Atangana" }, organization: ORG_SAWA, notes: "", updated_at: "2026-06-01T08:00:00Z", version: 6 },
  ]);

const STAGES = ["NEW", "CONTACTED", "DEMO", "PROPOSAL", "WON", "LOST"];
const next = (s: string) => (s === "WON" || s === "LOST" ? [] : [STAGES[STAGES.indexOf(s) + 1], "LOST"].filter((x, i, a) => x && a.indexOf(x) === i));

const flags = (w: World) =>
  rows(w, "saas:flags", () => [
    { id: "ff-1", key: "bim-viewer-v2", description: "Nouvelle visionneuse IFC (three.js).", feature_id: "M10-01", stage: "PROGRESSIVE", rollout_percent: 25, organizations: [], updated_at: "2026-11-28T08:00:00Z", updated_by: { id: "u-rm", name: "Richard Mballa" }, version: 4 },
    { id: "ff-2", key: "approval-inbox", description: "Boîte de validation unifiée.", feature_id: null, stage: "SELECTED", rollout_percent: null, organizations: [{ id: ORG_SAWA, name: "BTP Sawa SARL" }], updated_at: "2026-12-02T08:00:00Z", updated_by: { id: "u-sa", name: "Samuel Biya" }, version: 2 },
    { id: "ff-3", key: "voice-reminders", description: "Relances vocales des factures.", feature_id: "M6-14", stage: "GENERAL", rollout_percent: null, organizations: [], updated_at: "2026-10-10T08:00:00Z", updated_by: null, version: 7 },
  ]);
const ORDER = ["INTERNAL", "SELECTED", "PROGRESSIVE", "GENERAL", "KILLED"];

export const saasRoutes: Route[] = [
  route("GET", "/api/v1/platform/crm/leads/", (c) => {
    const d = staff(c, "crm");
    if (d) return d;
    const stage = c.query.get("stage") ?? "";
    const q = (c.query.get("search") ?? "").toLowerCase();
    const list = leads(c.session!.world)
      .filter((l) => (!stage || l.stage === stage) && (!q || `${l.company} ${l.contact_name}`.toLowerCase().includes(q)))
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    return page(list, c.query);
  }),
  route("POST", "/api/v1/platform/crm/leads/", (c) => {
    const d = staff(c, "crm");
    if (d) return d;
    const b = c.body;
    const company = String(b.company ?? "").trim();
    if (company.length < 2) return fieldErrors({ company: "This field is required." });
    if (leads(c.session!.world).some((l) => String(l.company).toLowerCase() === company.toLowerCase())) return fieldErrors({ company: "A prospect with this name already exists." });
    const consent = b.marketing_consent === true;
    const u = me(c.session!);
    const row: Row = {
      id: newId("ld"),
      company,
      contact_name: String(b.contact_name ?? ""),
      email: String(b.email ?? ""),
      phone: String(b.phone ?? ""),
      country: String(b.country ?? ""),
      source: String(b.source ?? ""),
      stage: "NEW",
      marketing_consent: consent,
      consent_recorded_at: consent ? nowIso() : null,
      owner: { id: u.id, name: `${u.first_name} ${u.last_name}` },
      organization: null,
      notes: String(b.notes ?? ""),
      updated_at: nowIso(),
      version: 1,
    };
    leads(c.session!.world).unshift(row);
    return ok(row, 201);
  }),
  route("POST", "/api/v1/platform/crm/leads/{id}/stage/", (c) => {
    const d = staff(c, "crm");
    if (d) return d;
    const l = leads(c.session!.world).find((x) => x.id === c.params.id);
    if (!l) return err(404, "NOT_FOUND", "Not found.");
    if (Number(c.body.version) !== l.version) return versionConflict(l.version as number);
    const to = String(c.body.stage ?? "");
    if (!next(String(l.stage)).includes(to)) return err(409, "INVALID_TRANSITION", "This stage change is not allowed.", "stage");
    if (to === "LOST" && String(c.body.note ?? "").trim().length < 5) return fieldErrors({ note: "Say why the prospect is lost." });
    Object.assign(l, { stage: to, updated_at: nowIso(), version: (l.version as number) + 1, notes: c.body.note ? `${l.notes}${l.notes ? "\n" : ""}${String(c.body.note)}` : l.notes });
    return ok(l);
  }),
  route("GET", "/api/v1/platform/metrics/financial/", (c) => {
    const d = staff(c, "metrics");
    if (d) return d;
    const period = c.query.get("period") ?? "30d";
    if (!["30d", "90d", "12m"].includes(period)) return fieldErrors({ period: "Unknown period." });
    const k = period === "12m" ? 11.4 : period === "90d" ? 2.9 : 1;
    return ok({
      period,
      currency: "XAF",
      as_of: "2026-12-06T06:00:00Z",
      mrr: "18450000.00",
      arr: "221400000.00",
      active_subscriptions: 212,
      trialing: 31,
      past_due: 9,
      churn_rate: "2.4",
      arpa: "87028.30",
      collected: (17890000 * k).toFixed(2),
      failed_payments: Math.round(14 * k),
      by_plan: [
        { key: "PLAN_ESSENTIEL", label: "Essentiel", subscriptions: 121, mrr: "5324000.00" },
        { key: "PLAN_PROFESSIONNEL", label: "Professionnel", subscriptions: 74, mrr: "6586000.00" },
        { key: "PLAN_ENTREPRISE", label: "Entreprise", subscriptions: 17, mrr: "6540000.00" },
      ],
      by_country: [
        { key: "CM", label: "Cameroun", subscriptions: 168, mrr: "14210000.00" },
        { key: "SN", label: "Sénégal", subscriptions: 25, mrr: "2380000.00" },
        { key: "CI", label: "Côte d'Ivoire", subscriptions: 19, mrr: "1860000.00" },
      ],
    });
  }),
  route("GET", "/api/v1/platform/feature-flags/", (c) => staff(c, "flags") ?? ok(flags(c.session!.world))),
  route("PATCH", "/api/v1/platform/feature-flags/{id}/", (c) => {
    const d = staff(c, "flags");
    if (d) return d;
    const f = flags(c.session!.world).find((x) => x.id === c.params.id);
    if (!f) return err(404, "NOT_FOUND", "Not found.");
    if (Number(c.body.version) !== f.version) return versionConflict(f.version as number);
    const stage = String(c.body.stage ?? "");
    if (!ORDER.includes(stage)) return fieldErrors({ stage: "Unknown stage." });
    const reason = String(c.body.reason ?? "").trim();
    if ((stage === "KILLED" || ORDER.indexOf(stage) < ORDER.indexOf(String(f.stage))) && reason.length < 10) return fieldErrors({ reason: "A reason is required." });
    const pct = c.body.rollout_percent;
    if (stage === "PROGRESSIVE" && (typeof pct !== "number" || pct < 1 || pct > 99)) return fieldErrors({ rollout_percent: "Between 1 and 99." });
    const ids = Array.isArray(c.body.organizations) ? (c.body.organizations as string[]) : [];
    const orgs = ids.map((id) => c.session!.world.orgs.find((o) => o.id === id)).filter(Boolean);
    if (stage === "SELECTED" && (!ids.length || orgs.length !== ids.length)) return fieldErrors({ organizations: "Unknown organization." });
    const u = me(c.session!);
    Object.assign(f, {
      stage,
      rollout_percent: stage === "PROGRESSIVE" ? pct : null,
      organizations: stage === "SELECTED" ? orgs.map((o) => ({ id: o!.id, name: o!.name })) : [],
      updated_at: nowIso(),
      updated_by: { id: u.id, name: `${u.first_name} ${u.last_name}` },
      version: (f.version as number) + 1,
    });
    return ok(f);
  }),
];
