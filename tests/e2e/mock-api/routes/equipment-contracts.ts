/**
 * Sprint 22 — M15 Equipment and M16 Contracts.
 * - Equipment register and utilisation follow the contract (`/api/v1/workforce/{organization_id}/equipment/…`,
 *   utilisation keys from apps/workforce on develop).
 * - Fuel logs, work orders and every `/api/v1/contracts/…` operation are planned: same shapes as
 *   src/infrastructure/api/planned.ts.
 */
import { type Ctx, denied, err, fieldErrors, ok, page, type Reply, route, type Route, versionConflict } from "../kit.ts";
import { ORG_SAWA, PROJECT_A, PROJECT_B, type Row, type World } from "../world.ts";
import { me, membership } from "./core.ts";

const day = 86_400_000;
const dayAt = (d: number) => new Date(Date.now() + d * day).toISOString().slice(0, 10);
const isReply = (x: unknown): x is Reply => typeof x === "object" && x !== null && typeof (x as { status?: unknown }).status === "number";
const rows = (w: World, key: string, init: () => Row[]): Row[] => (w.rows[key] ??= init());

function role(c: Ctx, org: string, roles: readonly string[]): { role: string; readOnly: boolean } | Reply {
  const m = membership(c.session!, org);
  if (!m) return err(403, "NOT_ORG_MEMBER", "You are not a member of this organization.");
  if (!roles.includes(m.m.role)) return denied("PERMISSION_DENIED", "Your role does not give access to this feature.");
  return { role: m.m.role, readOnly: m.org.readOnly };
}

// ----- M15 equipment (M3-14 roles) -----

const EQUIPMENT_ROLES = ["CP", "ING"];
const equipment = (w: World) =>
  rows(w, "eq:items", () => [
    { id: "eq-1", organization: ORG_SAWA, name: "Pelle hydraulique CAT 320", asset_code: "PEL-01", category: "earthmoving", status: "assigned", is_rented: false, daily_rental_rate: "0.00", supplier_name: "", acquisition_date: "2024-03-01", acquisition_cost: "95000000.00", salvage_value: "15000000.00", useful_life_years: 8, notes: "", annual_depreciation: "10000000.00", net_book_value: "67500000.00", created_at: "2024-03-01T08:00:00Z", updated_at: "2026-11-30T08:00:00Z" },
    { id: "eq-2", organization: ORG_SAWA, name: "Grue mobile Liebherr 45 t", asset_code: "GRU-02", category: "lifting", status: "available", is_rented: true, daily_rental_rate: "350000.00", supplier_name: "Locamat Douala", acquisition_date: null, acquisition_cost: "0.00", salvage_value: "0.00", useful_life_years: 1, notes: "", annual_depreciation: "0.00", net_book_value: "0.00", created_at: "2026-09-01T08:00:00Z", updated_at: "2026-11-20T08:00:00Z" },
    { id: "eq-3", organization: ORG_SAWA, name: "Bétonnière 350 L", asset_code: "BET-07", category: "concrete", status: "maintenance", is_rented: false, daily_rental_rate: "0.00", supplier_name: "", acquisition_date: "2022-06-15", acquisition_cost: "2400000.00", salvage_value: "200000.00", useful_life_years: 5, notes: "", annual_depreciation: "440000.00", net_book_value: "380000.00", created_at: "2022-06-15T08:00:00Z", updated_at: "2026-12-01T08:00:00Z" },
  ]);
const fuel = (w: World) =>
  rows(w, "eq:fuel", () => [
    { id: "fl-1", equipment: "eq-1", date: dayAt(-3), liters: "120.50", cost: "84350.00", meter_reading: 4210, project: PROJECT_A, recorded_by: { id: "u-tec", name: "Thierry Abena" } },
    { id: "fl-2", equipment: "eq-1", date: dayAt(-1), liters: "98.00", cost: "68600.00", meter_reading: 4228, project: PROJECT_A, recorded_by: { id: "u-tec", name: "Thierry Abena" } },
  ]);
const orders = (w: World) =>
  rows(w, "eq:orders", () => [
    { id: "wo-1", equipment: "eq-3", number: "OT-2026-031", kind: "CORRECTIVE", status: "IN_PROGRESS", title: "Remplacement de la courroie", due_date: dayAt(-2), completed_at: null, cost: null },
    { id: "wo-2", equipment: "eq-1", number: "OT-2026-029", kind: "PREVENTIVE", status: "OPEN", title: "Vidange 500 h", due_date: dayAt(6), completed_at: null, cost: null },
    { id: "wo-3", equipment: "eq-1", number: "OT-2026-017", kind: "INSPECTION", status: "DONE", title: "Contrôle réglementaire de levage", due_date: dayAt(-40), completed_at: dayAt(-41), cost: "150000.00" },
  ]);

function equipmentOf(c: Ctx, org: string): Row | Reply {
  const r = role(c, org, EQUIPMENT_ROLES);
  if (isReply(r)) return r;
  const e = equipment(c.session!.world).find((x) => x.id === c.params.id && x.organization === org);
  return e ?? err(404, "NOT_FOUND", "Not found.");
}

const equipmentRoutes: Route[] = [
  route("GET", "/api/v1/workforce/{organization_id}/equipment/", (c) => {
    const org = c.params.organization_id!;
    const r = role(c, org, EQUIPMENT_ROLES);
    if (isReply(r)) return r;
    const q = (c.query.get("search") ?? "").toLowerCase();
    return page(equipment(c.session!.world).filter((e) => e.organization === org && (!q || `${e.name} ${e.asset_code}`.toLowerCase().includes(q))), c.query);
  }),
  route("GET", "/api/v1/workforce/{organization_id}/equipment/{id}/utilization/", (c) => {
    const e = equipmentOf(c, c.params.organization_id!);
    if (isReply(e)) return e;
    const assigned = e.id === "eq-1" ? 54 : e.id === "eq-2" ? 12 : 0;
    const rate = Number(e.daily_rental_rate);
    return ok({ equipment: e.id, window_days: 90, assigned_days: assigned, utilization_percent: Math.round((assigned / 90) * 1000) / 10, rental_cost_assigned_days: (rate * assigned).toFixed(2) });
  }),
  route("GET", "/api/v1/equipment/{id}/fuel-logs/", (c) => {
    const e = equipmentOf(c, c.query.get("organization") ?? "");
    if (isReply(e)) return e;
    return ok(fuel(c.session!.world).filter((f) => f.equipment === e.id));
  }),
  route("GET", "/api/v1/equipment/{id}/work-orders/", (c) => {
    const e = equipmentOf(c, c.query.get("organization") ?? "");
    if (isReply(e)) return e;
    return ok(orders(c.session!.world).filter((o) => o.equipment === e.id));
  }),
];

// ----- M16 contracts (M3-18 roles; planned apps/contracts) -----

const CONTRACT_ROLES = ["CP", "FIN"];
/** Server-side lifecycle: the web only offers what this table allows. */
const FLOW: Record<string, string[]> = {
  DRAFT: ["NEGOTIATION", "TERMINATED"],
  NEGOTIATION: ["PENDING_APPROVAL", "DRAFT", "TERMINATED"],
  PENDING_APPROVAL: ["APPROVED", "NEGOTIATION"],
  APPROVED: ["SIGNED"],
  SIGNED: ["ACTIVE"],
  ACTIVE: ["SUSPENDED", "PRACTICAL_COMPLETION", "TERMINATED"],
  SUSPENDED: ["ACTIVE", "TERMINATED"],
  PRACTICAL_COMPLETION: ["DEFECTS_LIABILITY"],
  DEFECTS_LIABILITY: ["FINAL_ACCOUNT"],
  FINAL_ACCOUNT: ["CLOSED"],
  CLOSED: [],
  TERMINATED: [],
};
const PROJECTS: Record<string, { id: string; name: string }> = {
  [PROJECT_A]: { id: PROJECT_A, name: "Immeuble R+4 Bonapriso" },
  [PROJECT_B]: { id: PROJECT_B, name: "Pont de la Dibamba" },
};
const contracts = (w: World) =>
  rows(w, "ct:contracts", () => [
    { id: "ct-1", organization: ORG_SAWA, reference: "CT-2026-004", title: "Marché de travaux gros œuvre", kind: "CLIENT", counterparty: "SCI Bonapriso Résidences", project: PROJECTS[PROJECT_A], value: "1450000000.00", currency: "XAF", status: "ACTIVE", start_date: "2026-02-01", end_date: "2027-07-31", version: 3 },
    { id: "ct-2", organization: ORG_SAWA, reference: "CT-2026-011", title: "Sous-traitance étanchéité", kind: "SUBCONTRACT", counterparty: "Étanche Pro SARL", project: PROJECTS[PROJECT_A], value: "86000000.00", currency: "XAF", status: "NEGOTIATION", start_date: null, end_date: null, version: 1 },
    { id: "ct-3", organization: ORG_SAWA, reference: "CT-2025-019", title: "Fourniture d'acier HA", kind: "SUPPLY", counterparty: "Aciéries du Littoral", project: PROJECTS[PROJECT_B], value: "212000000.00", currency: "XAF", status: "DEFECTS_LIABILITY", start_date: "2025-05-01", end_date: "2026-05-31", version: 6 },
  ]);
const claims = (w: World) =>
  rows(w, "ct:claims", () => [
    { id: "cl-1", contract: "ct-1", reference: "RCL-2026-002", type: "EXTENSION_OF_TIME", title: "Pluies exceptionnelles de septembre", status: "UNDER_REVIEW", amount_claimed: null, days_claimed: 21, amount_granted: null, days_granted: null, currency: "XAF", submitted_at: "2026-10-04T09:00:00Z", decided_by: null, decision_reason: "", submitted_by: "u-ing" },
    { id: "cl-2", contract: "ct-1", reference: "RCL-2026-003", type: "ADDITIONAL_COST", title: "Renforcement des fondations (sol)", status: "SUBMITTED", amount_claimed: "38500000.00", days_claimed: null, amount_granted: null, days_granted: null, currency: "XAF", submitted_at: "2026-11-18T09:00:00Z", decided_by: null, decision_reason: "", submitted_by: "u-cp" },
    { id: "cl-3", contract: "ct-3", reference: "RCL-2025-007", type: "VARIATION", title: "Changement de nuance d'acier", status: "ACCEPTED", amount_claimed: "4200000.00", days_claimed: null, amount_granted: "4200000.00", days_granted: null, currency: "XAF", submitted_at: "2025-09-02T09:00:00Z", decided_by: { id: "u-cp", name: "Chantal Mbarga" }, decision_reason: "Variation demandée par le bureau de contrôle.", submitted_by: "u-fin" },
  ]);
const obligations = (w: World) =>
  rows(w, "ct:obligations", () => [
    { id: "ob-1", contract: "ct-1", title: "Remise de la garantie de bonne exécution", party: "US", due_date: dayAt(-5), status: "PENDING" },
    { id: "ob-2", contract: "ct-1", title: "Paiement de la situation n°3", party: "COUNTERPARTY", due_date: dayAt(10), status: "PENDING" },
    { id: "ob-3", contract: "ct-1", title: "Plan d'assurance qualité", party: "US", due_date: dayAt(-60), status: "MET" },
  ]);

function contractView(r: Row, readOnly: boolean) {
  return { ...r, allowed_transitions: readOnly ? [] : FLOW[r.status as string] ?? [] };
}
function claimView(r: Row, userId: string, readOnly: boolean) {
  const open = r.status === "SUBMITTED" || r.status === "UNDER_REVIEW";
  const { submitted_by: by, ...rest } = r;
  // Nobody decides their own claim (separation of duties).
  return { ...rest, can_decide: !readOnly && open && by !== userId };
}
function contractOf(c: Ctx, id: string): { row: Row; role: string; readOnly: boolean } | Reply {
  const org = c.query.get("organization") ?? (typeof c.body.organization === "string" ? c.body.organization : "");
  const r = role(c, org, CONTRACT_ROLES);
  if (isReply(r)) return r;
  const row = contracts(c.session!.world).find((x) => x.id === id && x.organization === org);
  return row ? { row, ...r } : err(404, "NOT_FOUND", "Not found.");
}

const contractRoutes: Route[] = [
  route("GET", "/api/v1/contracts/", (c) => {
    const org = c.query.get("organization") ?? "";
    const r = role(c, org, CONTRACT_ROLES);
    if (isReply(r)) return r;
    const status = c.query.get("status");
    return page(contracts(c.session!.world).filter((x) => x.organization === org && (!status || x.status === status)).map((x) => contractView(x, r.readOnly)), c.query);
  }),
  route("POST", "/api/v1/contracts/{id}/transition/", (c) => {
    const x = contractOf(c, c.params.id!);
    if (isReply(x)) return x;
    if (x.readOnly) return denied("READ_ONLY", "This organization is read-only.");
    if (Number(c.body.version) !== x.row.version) return versionConflict(x.row.version as number);
    const to = String(c.body.to ?? "");
    if (!(FLOW[x.row.status as string] ?? []).includes(to)) return err(409, "INVALID_TRANSITION", "This transition is not allowed from the current state.", "to");
    Object.assign(x.row, { status: to, version: (x.row.version as number) + 1 });
    return ok(contractView(x.row, false));
  }),
  route("GET", "/api/v1/contracts/{id}/claims/", (c) => {
    const x = contractOf(c, c.params.id!);
    if (isReply(x)) return x;
    const uid = me(c.session!).id;
    return ok(claims(c.session!.world).filter((k) => k.contract === x.row.id).map((k) => claimView(k, uid, x.readOnly)));
  }),
  route("POST", "/api/v1/contracts/claims/{id}/decision/", (c) => {
    const claim = claims(c.session!.world).find((k) => k.id === c.params.id);
    if (!claim) return err(404, "NOT_FOUND", "Not found.");
    const x = contractOf(c, claim.contract as string);
    if (isReply(x)) return x;
    const uid = me(c.session!).id;
    if (x.readOnly) return denied("READ_ONLY", "This organization is read-only.");
    if (claim.submitted_by === uid) return denied("SELF_APPROVAL", "You cannot decide a claim you submitted.");
    if (claim.status !== "SUBMITTED" && claim.status !== "UNDER_REVIEW") return err(409, "INVALID_TRANSITION", "This claim is already decided.");
    const outcome = String(c.body.outcome ?? "");
    const reason = String(c.body.reason ?? "").trim();
    const errors: Record<string, string> = {};
    if (!["ACCEPTED", "PARTIALLY_ACCEPTED", "REJECTED"].includes(outcome)) errors.outcome = "Choix invalide.";
    if (reason.length < 10) errors.reason = "Motif obligatoire (10 caractères au moins).";
    if (outcome === "PARTIALLY_ACCEPTED" && c.body.amount_granted == null && c.body.days_granted == null) errors.amount_granted = "Indiquez ce qui est accordé.";
    if (Object.keys(errors).length) return fieldErrors(errors);
    const full = outcome === "ACCEPTED";
    Object.assign(claim, {
      status: outcome,
      decision_reason: reason,
      decided_by: { id: uid, name: `${me(c.session!).first_name} ${me(c.session!).last_name}` },
      amount_granted: full ? claim.amount_claimed : outcome === "REJECTED" ? null : (c.body.amount_granted as string | null),
      days_granted: full ? claim.days_claimed : outcome === "REJECTED" ? null : (c.body.days_granted as number | null),
    });
    return ok(claimView(claim, uid, false));
  }),
  route("GET", "/api/v1/contracts/{id}/obligations/", (c) => {
    const x = contractOf(c, c.params.id!);
    if (isReply(x)) return x;
    return ok(obligations(c.session!.world).filter((o) => o.contract === x.row.id));
  }),
];

export const equipmentContractRoutes: Route[] = [...equipmentRoutes, ...contractRoutes];
