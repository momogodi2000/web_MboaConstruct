/**
 * Sprint 23.
 * - M11-02 supplier side: `/api/v1/procurement/supplier-portal/…` is in the contract (typed); the
 *   caller must hold a supplier (FOU) membership, and only sees their own profile and catalogue.
 * - Handover and warranty with the client defect portal: `/api/v1/handover/…` is planned, same
 *   shapes as src/infrastructure/api/planned.ts.
 */
import { type Ctx, denied, err, fieldErrors, newId, noContent, nowIso, ok, page, type Reply, route, type Route } from "../kit.ts";
import { ORG_SAWA, PROJECT_A, PROJECT_B, type Row, type World } from "../world.ts";
import { me, membership } from "./core.ts";

const day = 86_400_000;
const dayAt = (d: number) => new Date(Date.now() + d * day).toISOString().slice(0, 10);
const isoAt = (d: number) => new Date(Date.now() + d * day).toISOString();
const isReply = (x: unknown): x is Reply => typeof x === "object" && x !== null && typeof (x as { status?: unknown }).status === "number";
const rows = (w: World, key: string, init: () => Row[]): Row[] => (w.rows[key] ??= init());
const nameOf = (c: Ctx) => `${me(c.session!).first_name} ${me(c.session!).last_name}`;
const DECIMAL = /^\d{1,12}(\.\d{1,2})?$/;

// ----- M11-02 supplier portal (contract) -----

function supplier(c: Ctx): Row | Reply {
  const p = me(c.session!);
  if (!p.memberships.some((m) => m.role === "FOU")) return denied("PERMISSION_DENIED", "Reserved to supplier accounts.");
  const list = rows(c.session!.world, "sp:profile", () => [
    {
      id: "sup-1",
      owner_user: "u-fou",
      organization: ORG_SAWA,
      name: "Kamga Matériaux SARL",
      code: "KMAT",
      business_type: "SME",
      registration_number: "RC/DLA/2019/B/1234",
      tax_id: "M0519000012345",
      contact_name: "François Kamga",
      contact_email: "fou@demo.cm",
      contact_phone: "+237 699 00 00 00",
      address: "Rue de la Joie, Akwa",
      city: "Douala",
      country: "CM",
      region_name: "Littoral",
      rating: "4.20",
      is_approved: true,
      is_active: true,
      payment_terms_days: 30,
      notes: "",
      formality_status: "REGISTERED",
      formality_verified_at: "2026-03-01T00:00:00Z",
      payment_reliability_rating: null,
      created_at: "2025-01-10T08:00:00Z",
      updated_at: "2026-11-01T08:00:00Z",
    },
  ]);
  return list.find((x) => x.owner_user === p.id) ?? err(404, "NOT_FOUND", "No supplier profile.");
}
const catalog = (w: World) =>
  rows(w, "sp:catalog", () => [
    { id: "ci-1", supplier: "sup-1", supplier_name: "Kamga Matériaux SARL", price_item: null, sku: "CIM-425", name: "Ciment CPJ 42.5 (sac 50 kg)", description: "", unit: "sac", unit_price: "5200.00", currency: "XAF", min_order_qty: "50.000", lead_time_days: 2, is_available: true, created_at: "2026-01-05T08:00:00Z", updated_at: "2026-11-02T08:00:00Z" },
    { id: "ci-2", supplier: "sup-1", supplier_name: "Kamga Matériaux SARL", price_item: null, sku: "HA12", name: "Acier HA12 (barre 12 m)", description: "", unit: "barre", unit_price: "7800.00", currency: "XAF", min_order_qty: "", lead_time_days: 5, is_available: true, created_at: "2026-01-05T08:00:00Z", updated_at: "2026-11-02T08:00:00Z" },
  ]);
const rfqs = (w: World) =>
  rows(w, "sp:rfqs", () => [
    { id: "rfq-1", reference: "DDP-2026-018", title: "Ciment pour dalle R+3", description: "600 sacs livrés sur chantier.", category: "ciment", delivery_location: "Bonapriso, Douala", deadline: isoAt(4), status: "SENT", organization: ORG_SAWA, project: PROJECT_A, created_by: "u-cp", source_purchase_order: null, created_at: isoAt(-3), updated_at: isoAt(-3) },
    { id: "rfq-2", reference: "DDP-2026-011", title: "Acier HA10", description: "", category: "acier", delivery_location: "Dibamba", deadline: isoAt(-6), status: "CLOSED", organization: ORG_SAWA, project: PROJECT_B, created_by: "u-cp", source_purchase_order: null, created_at: isoAt(-20), updated_at: isoAt(-6) },
  ]);

function itemFields(c: Ctx, partial: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  const b = c.body;
  if (!partial || "name" in b) if (!String(b.name ?? "").trim()) e.name = "Ce champ est obligatoire.";
  if (!partial || "unit" in b) if (!String(b.unit ?? "").trim()) e.unit = "Ce champ est obligatoire.";
  if (!partial || "unit_price" in b) if (!DECIMAL.test(String(b.unit_price ?? "")) || Number(b.unit_price) <= 0) e.unit_price = "Prix invalide.";
  return e;
}
function ownItem(c: Ctx): { s: Row; item: Row } | Reply {
  const s = supplier(c);
  if (isReply(s)) return s;
  const item = catalog(c.session!.world).find((x) => x.id === c.params.id && x.supplier === s.id);
  return item ? { s, item } : err(404, "NOT_FOUND", "Not found.");
}

const supplierRoutes: Route[] = [
  route("GET", "/api/v1/procurement/supplier-portal/profile/", (c) => {
    const s = supplier(c);
    return isReply(s) ? s : ok(s);
  }),
  route("PATCH", "/api/v1/procurement/supplier-portal/profile/", (c) => {
    const s = supplier(c);
    if (isReply(s)) return s;
    for (const k of ["is_approved", "rating", "formality_status", "formality_verified_at", "owner_user", "organization"]) if (k in c.body) return fieldErrors({ [k]: "Ce champ ne peut pas être modifié." });
    if (c.body.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c.body.contact_email))) return fieldErrors({ contact_email: "Adresse e-mail invalide." });
    Object.assign(s, c.body, { updated_at: nowIso() });
    return ok(s);
  }),
  route("GET", "/api/v1/procurement/supplier-portal/catalog/", (c) => {
    const s = supplier(c);
    if (isReply(s)) return s;
    const q = (c.query.get("search") ?? "").toLowerCase();
    return page(catalog(c.session!.world).filter((x) => x.supplier === s.id && (!q || `${x.name} ${x.sku}`.toLowerCase().includes(q))), c.query);
  }),
  route("POST", "/api/v1/procurement/supplier-portal/catalog/", (c) => {
    const s = supplier(c);
    if (isReply(s)) return s;
    const e = itemFields(c, false);
    if (Object.keys(e).length) return fieldErrors(e);
    const row: Row = { id: newId("ci"), supplier: s.id, supplier_name: s.name, price_item: null, sku: "", description: "", currency: "XAF", min_order_qty: "", lead_time_days: 0, is_available: true, ...c.body, created_at: nowIso(), updated_at: nowIso() } as Row;
    catalog(c.session!.world).unshift(row);
    return ok(row, 201);
  }),
  route("PUT", "/api/v1/procurement/supplier-portal/catalog/{id}/", (c) => {
    const x = ownItem(c);
    if (isReply(x)) return x;
    const e = itemFields(c, false);
    if (Object.keys(e).length) return fieldErrors(e);
    Object.assign(x.item, c.body, { updated_at: nowIso() });
    return ok(x.item);
  }),
  route("PATCH", "/api/v1/procurement/supplier-portal/catalog/{id}/", (c) => {
    const x = ownItem(c);
    if (isReply(x)) return x;
    const e = itemFields(c, true);
    if (Object.keys(e).length) return fieldErrors(e);
    Object.assign(x.item, c.body, { updated_at: nowIso() });
    return ok(x.item);
  }),
  route("DELETE", "/api/v1/procurement/supplier-portal/catalog/{id}/", (c) => {
    const x = ownItem(c);
    if (isReply(x)) return x;
    const list = catalog(c.session!.world);
    list.splice(list.indexOf(x.item), 1);
    return noContent();
  }),
  route("GET", "/api/v1/procurement/supplier-portal/rfqs/", (c) => {
    const s = supplier(c);
    return isReply(s) ? s : ok(rfqs(c.session!.world));
  }),
  route("POST", "/api/v1/procurement/supplier-portal/rfqs/{rfq_id}/submit-quotation/", (c) => {
    const s = supplier(c);
    if (isReply(s)) return s;
    const rfq = rfqs(c.session!.world).find((r) => r.id === c.params.rfq_id);
    if (!rfq) return err(404, "NOT_FOUND", "Not found.");
    if (rfq.status !== "SENT" || Date.parse(String(rfq.deadline)) <= Date.now()) return err(409, "RFQ_CLOSED", "This request for quotation is closed.");
    const e: Record<string, string> = {};
    if (!DECIMAL.test(String(c.body.total_amount ?? "")) || Number(c.body.total_amount) <= 0) e.total_amount = "Montant invalide.";
    if (!String(c.body.payment_terms ?? "").trim()) e.payment_terms = "Ce champ est obligatoire.";
    if (!String(c.body.notes ?? "").trim()) e.notes = "Ce champ est obligatoire.";
    if (Object.keys(e).length) return fieldErrors(e);
    const q: Row = { id: newId("sq"), reference: `OFF-${rfq.reference}`, rfq: rfq.id, supplier: s.id, total_amount: c.body.total_amount, currency: "XAF", valid_until: c.body.valid_until ?? null, delivery_days: c.body.delivery_days ?? null, payment_terms: c.body.payment_terms, notes: c.body.notes, status: "SUBMITTED", is_selected: false, selected_at: null, selected_by: null, created_at: nowIso(), updated_at: nowIso() };
    rows(c.session!.world, "sp:quotes", () => []).push(q);
    return ok(q, 201);
  }),
];

// ----- handover, warranty and client defects (planned) -----

const HANDOVER_ROLES = ["CP", "ING", "FIN", "DOC", "CLI"];
const CONTRACTOR = ["CP", "ING"];
const warranties = () => [
  { project: { id: PROJECT_A, name: "Immeuble R+4 Bonapriso" }, handover_date: dayAt(-120), warranty_ends_at: dayAt(245), retention_release_on: dayAt(245) },
  { project: { id: PROJECT_B, name: "Pont de la Dibamba" }, handover_date: dayAt(-400), warranty_ends_at: dayAt(-35), retention_release_on: dayAt(-35) },
];
const defects = (w: World) =>
  rows(w, "ho:defects", () => [
    { id: "df-1", organization: ORG_SAWA, reference: "RES-2026-004", project: { id: PROJECT_A, name: "Immeuble R+4 Bonapriso" }, title: "Infiltration en toiture-terrasse", description: "Traces d'humidité au plafond du séjour, appartement 4B, après les pluies.", location: "Appartement 4B, séjour", severity: "MAJOR", status: "REPORTED", reported_at: isoAt(-3), reported_by: { id: "u-cli", name: "Claire Fotso" }, response_due_at: isoAt(-1), resolution_note: "" },
    { id: "df-2", organization: ORG_SAWA, reference: "RES-2026-002", project: { id: PROJECT_A, name: "Immeuble R+4 Bonapriso" }, title: "Porte palière qui frotte", description: "La porte palière du 2e étage frotte sur le seuil.", location: "Palier 2e étage", severity: "MINOR", status: "RESOLVED", reported_at: isoAt(-30), reported_by: { id: "u-cli", name: "Claire Fotso" }, response_due_at: isoAt(-28), resolution_note: "Porte rabotée et réglée le 12 novembre." },
  ]);
const FLOW: Record<string, string[]> = { REPORTED: ["ACKNOWLEDGED", "REJECTED"], ACKNOWLEDGED: ["IN_PROGRESS", "REJECTED"], IN_PROGRESS: ["RESOLVED"], RESOLVED: ["CLOSED"], REJECTED: [], CLOSED: [] };
/** The contractor moves a defect on; the client closes it once resolved. */
function allowed(r: Row, role: string, readOnly: boolean): string[] {
  if (readOnly) return [];
  const next = FLOW[r.status as string] ?? [];
  if (role === "CLI") return next.filter((s) => s === "CLOSED");
  return CONTRACTOR.includes(role) ? next.filter((s) => s !== "CLOSED") : [];
}
function roleIn(c: Ctx): { org: string; role: string; readOnly: boolean } | Reply {
  const org = c.query.get("organization") ?? (typeof c.body.organization === "string" ? c.body.organization : "");
  const m = membership(c.session!, org);
  if (!m) return err(403, "NOT_ORG_MEMBER", "You are not a member of this organization.");
  if (!HANDOVER_ROLES.includes(m.m.role)) return denied("PERMISSION_DENIED", "Your role does not give access to this feature.");
  return { org, role: m.m.role, readOnly: m.org.readOnly };
}

const handoverRoutes: Route[] = [
  route("GET", "/api/v1/handover/warranties/", (c) => {
    const r = roleIn(c);
    return isReply(r) ? r : ok(warranties());
  }),
  route("GET", "/api/v1/handover/defects/", (c) => {
    const r = roleIn(c);
    if (isReply(r)) return r;
    const open = c.query.get("status") !== "all";
    const uid = me(c.session!).id;
    const list = defects(c.session!.world).filter((d) => d.organization === r.org && (r.role !== "CLI" || (d.reported_by as { id: string }).id === uid) && (!open || !["RESOLVED", "REJECTED", "CLOSED"].includes(d.status as string)));
    return page(list.map((d) => ({ ...d, allowed_transitions: allowed(d, r.role, r.readOnly) })), c.query);
  }),
  route("POST", "/api/v1/handover/defects/", (c) => {
    const r = roleIn(c);
    if (isReply(r)) return r;
    if (r.readOnly) return denied("READ_ONLY", "This organization is read-only.");
    const w = warranties().find((x) => x.project.id === c.body.project);
    const e: Record<string, string> = {};
    if (!w || w.warranty_ends_at < dayAt(0)) e.project = "Ce projet n'est pas sous garantie.";
    if (String(c.body.title ?? "").trim().length < 5) e.title = "Ce champ est obligatoire.";
    if (String(c.body.description ?? "").trim().length < 10) e.description = "Décrivez le désordre (10 caractères au moins).";
    if (!String(c.body.location ?? "").trim()) e.location = "Ce champ est obligatoire.";
    if (Object.keys(e).length) return fieldErrors(e);
    const list = defects(c.session!.world);
    const sev = String(c.body.severity ?? "MINOR");
    const row: Row = {
      id: newId("df"),
      organization: r.org,
      reference: `RES-2026-${String(list.length + 3).padStart(3, "0")}`,
      project: w!.project,
      title: String(c.body.title).trim(),
      description: String(c.body.description).trim(),
      location: String(c.body.location).trim(),
      severity: sev,
      status: "REPORTED",
      reported_at: nowIso(),
      reported_by: { id: me(c.session!).id, name: nameOf(c) },
      response_due_at: isoAt(sev === "CRITICAL" ? 1 : sev === "MAJOR" ? 3 : 7),
      resolution_note: "",
    };
    list.unshift(row);
    return ok({ ...row, allowed_transitions: allowed(row, r.role, false) }, 201);
  }),
  route("POST", "/api/v1/handover/defects/{id}/transition/", (c) => {
    const r = roleIn(c);
    if (isReply(r)) return r;
    const d = defects(c.session!.world).find((x) => x.id === c.params.id && x.organization === r.org);
    if (!d) return err(404, "NOT_FOUND", "Not found.");
    const to = String(c.body.to ?? "");
    if (!allowed(d, r.role, r.readOnly).includes(to)) return err(409, "INVALID_TRANSITION", "This change is not allowed.", "to");
    const note = String(c.body.note ?? "").trim();
    if ((to === "REJECTED" || to === "RESOLVED") && note.length < 5) return fieldErrors({ note: "Indiquez pourquoi." });
    Object.assign(d, { status: to, ...(note ? { resolution_note: note } : {}) });
    return ok({ ...d, allowed_transitions: allowed(d, r.role, false) });
  }),
];

export const handoverSupplierRoutes: Route[] = [...supplierRoutes, ...handoverRoutes];
