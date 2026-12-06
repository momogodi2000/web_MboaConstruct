/**
 * Phase D endpoints: documents, discussions/comments, invoices, work statements, purchase orders
 * and payments, shared by internal roles and external guests (client, supplier, subcontractor).
 * Feature checks follow the backend views (apps/documents, apps/collaboration, apps/finance).
 */
import { type Ctx, denied, err, fieldErrors, newId, nowIso, ok, page, type Reply, route, type Route, type Session, versionConflict } from "../kit.ts";
import { featureMap, ORG_SAWA, PROJECT_A, PROJECT_B, type Row, type World } from "../world.ts";
import { audit } from "./admin.ts";
import { me } from "./core.ts";

const GUESTS = new Set(["CLI", "FOU", "STR"]);
const prm = (c: Ctx, k: string): string => c.params[k] ?? "";
const s = (c: Ctx, k: string) => (typeof c.body[k] === "string" ? (c.body[k] as string) : "");

export function rows(w: World, key: string, init: () => Row[]): Row[] {
  w.rows[key] ??= init();
  return w.rows[key]!;
}

export const roleIn = (sess: Session, org: string) => me(sess).memberships.find((m) => m.org === org)?.role ?? null;

/** null when the feature allows the call in the record's organization, else the backend denial. */
export function feature(sess: Session, org: string, featureId: string, write: boolean): Reply | null {
  const role = roleIn(sess, org);
  const o = sess.world.orgs.find((x) => x.id === org);
  if (!role || !o) return err(404, "NOT_FOUND", "Not found.");
  const d = featureMap(o, role)[featureId] as { allowed: boolean; reason: string; can_write: boolean; write_reason: string };
  if (!d.allowed) return denied(d.reason, `Feature ${featureId} is not available.`, 403, { feature_id: featureId });
  if (write && !d.can_write) return denied(d.write_reason, `Feature ${featureId} is read-only here.`, 403, { feature_id: featureId });
  return null;
}

const mine = (sess: Session, list: Row[]) => list.filter((r) => me(sess).memberships.some((m) => m.org === r.organization));

// ----- seed -----

export const documents = (w: World) =>
  rows(w, "documents", () =>
    (
      [
        ["doc-1", "Plan de ferraillage dalle R+2", "FER-12", "C", "REVIEW", true],
        ["doc-2", "Rapport géotechnique", "GEO-01", "A", "APPROVED", true],
        ["doc-3", "Contrat de sous-traitance gros œuvre", "CTR-04", "B", "REVIEW", false],
        ["doc-4", "Note de calcul fondations", "NDC-07", "A", "DRAFT", false],
      ] as [string, string, string, string, string, boolean][]
    ).map(([id, title, num, rev, status, shared], i) => ({
      id,
      title,
      description: "",
      document_number: num,
      revision: rev,
      status,
      stamp: status === "APPROVED" ? "APPROVED" : "",
      stamped_at: status === "APPROVED" ? "2026-11-28T10:00:00Z" : null,
      tags: [],
      is_confidential: id === "doc-3",
      category: null,
      category_details: { id: "cat-1", name: "Plans", code: "PLN" },
      folder: null,
      folder_details: { id: "fold-1", name: "Gros œuvre", parent: null, project: PROJECT_A, children_count: 0, created_at: "2026-10-01T08:00:00Z", updated_at: "2026-10-01T08:00:00Z" },
      project: PROJECT_A,
      organization: ORG_SAWA,
      shared_with_guests: shared,
      current_version: { file_name: `${num}-${rev}.pdf`, file_size: 1_200_000 + i * 300_000 },
      uploaded_by: "u-doc",
      created_at: "2026-11-20T08:00:00Z",
      updated_at: new Date(Date.UTC(2026, 11, 4 - i, 9)).toISOString(),
    })),
  );

const discussions = (w: World) =>
  rows(w, "discussions", () => [
    { id: "dis-1", title: "Planning de coulage R+2", entity_type: "", entity_id: "", is_closed: false, project: PROJECT_A, organization: ORG_SAWA, created_by: "u-cp", comment_count: 2, created_at: "2026-12-01T08:00:00Z", updated_at: "2026-12-04T15:00:00Z" },
    { id: "dis-2", title: "Choix des menuiseries", entity_type: "", entity_id: "", is_closed: true, project: PROJECT_A, organization: ORG_SAWA, created_by: "u-cli", comment_count: 1, created_at: "2026-11-10T08:00:00Z", updated_at: "2026-11-12T08:00:00Z" },
  ]);

const comments = (w: World) =>
  rows(w, "comments", () => [
    { id: "cm-1", discussion: "dis-1", author: "u-cp", content: "Coulage prévu jeudi 7 h, merci de confirmer la livraison du béton.", parent: null, created_at: "2026-12-04T09:00:00Z" },
    { id: "cm-2", discussion: "dis-1", author: "u-fou", content: "Livraison confirmée : 2 toupies de 8 m³.", parent: null, created_at: "2026-12-04T15:00:00Z" },
    { id: "cm-3", discussion: "dis-2", author: "u-cli", content: "Nous retenons l'aluminium laqué blanc.", parent: null, created_at: "2026-11-12T08:00:00Z" },
  ]);

const commentJson = (r: Row) => ({ reply_count: 0, reactions: [], mentions: [], attachments: [], updated_at: r.created_at, source_language: "fr", is_edited: false, edited_at: null, is_deleted: false, ...r });

const invoices = (w: World) =>
  rows(w, "invoices", () => [
    inv("fa-1", "FAC-2026-041", "outgoing", "submitted", "4500000.00", "0.00", null),
    inv("fa-2", "FAC-2026-038", "outgoing", "approved", "2800000.00", "1000000.00", null),
    inv("fa-3", "FOU-778", "incoming", "draft", "1250000.00", "0.00", "sup-fou"),
    inv("fa-4", "STR-102", "incoming", "submitted", "3100000.00", "0.00", "sup-str"),
  ]);

function inv(id: string, number: string, type: string, status: string, total: string, paid: string, supplier: string | null): Row {
  return {
    id,
    lines: [],
    created_at: "2026-11-25T08:00:00Z",
    updated_at: "2026-11-25T08:00:00Z",
    version: 1,
    invoice_number: number,
    invoice_date: "2026-11-25",
    due_date: "2026-12-25",
    status,
    invoice_type: type,
    subtotal: total,
    tax_amount: "0.00",
    total_amount: total,
    currency: "XAF",
    notes: "",
    amount_paid: paid,
    paid_at: null,
    payment_reference: "",
    submitted_at: null,
    approved_at: null,
    cancelled_at: null,
    organization: ORG_SAWA,
    project: PROJECT_A,
    supplier,
    approved_by: null,
  };
}

const situations = (w: World) =>
  rows(w, "situations", () => [
    { id: "ws-1", created_at: "2026-11-30T08:00:00Z", updated_at: "2026-11-30T08:00:00Z", version: 1, situation_number: "SIT-2026-011", period_start: "2026-11-01", period_end: "2026-11-30", cumulative_amount: "12000000.00", current_period_amount: "3000000.00", retention_percent: "5.00", retention_amount: "150000.00", net_amount_due: "2850000.00", status: "submitted", submitted_at: "2026-12-01T08:00:00Z", paid_at: null, retention_released_at: null, cancelled_at: null, project: PROJECT_A, organization: ORG_SAWA, approved_by: null, submitted_by: "u-str" },
  ]);

const orders = (w: World) =>
  rows(w, "orders", () => [
    { id: "po-1", lines: [], created_at: "2026-12-02T08:00:00Z", updated_at: "2026-12-02T08:00:00Z", version: 1, po_number: "BC-2026-019", status: "submitted", order_date: "2026-12-02", expected_delivery_date: "2026-12-09", delivery_address: "Bonapriso, Douala", total_amount: "1850000.00", currency: "XAF", notes: "", submitted_at: "2026-12-02T09:00:00Z", requires_second_approval: false, approved_at: null, second_approved_at: null, dispatched_at: null, cancelled_at: null, organization: ORG_SAWA, project: PROJECT_B, supplier: "sup-fou", approved_by: null, second_approved_by: null },
  ]);

const payments = (w: World) =>
  rows(w, "payments", () => [
    { id: "pay-1", amount: "1000000.00", currency: "XAF", status: "SUCCESSFUL", status_v5: "SUCCESSFUL", payment_method: "MOBILE_MONEY", provider: "CAMPAY", checkout_url: "https://checkout.mock.test/x", expires_at: null, customer_country: "CM", mobile_money_operator: "MTN", provider_currency: "XAF", provider_amount: null, conversion_rate: null, conversion_source: "", refunded_amount: "0.00", is_reconciled: true, reconciled_at: null, reconciliation_notes: "", initiated_at: "2026-12-03T10:00:00Z", completed_at: "2026-12-03T10:02:00Z", invoice_reference: "FAC-2026-038", failure_reason: "", attempts: [], organization: ORG_SAWA },
    { id: "pay-0", amount: "75000.00", currency: "XAF", status: "COMPLETED", payment_method: "MOBILE_MONEY", provider: "CAMPAY", invoice_reference: "INV-2026-0042", initiated_at: "2026-11-01T09:00:00Z", completed_at: "2026-11-01T09:02:00Z", organization: ORG_SAWA },
  ]);

/** Guests only see what is shared with them (backend: NOT_SHARED_WITH_GUEST scoping). */
function visibleInvoice(sess: Session, r: Row): boolean {
  const role = roleIn(sess, String(r.organization));
  if (!role) return false;
  if (role === "FOU") return r.supplier === "sup-fou";
  if (role === "STR") return r.supplier === "sup-str";
  if (role === "CLI") return r.invoice_type === "outgoing";
  return true;
}

export function ifMatchCheck(c: Ctx, row: Row): Reply | null {
  const raw = String(c.headers["if-match"] ?? "").replace(/^W\//, "").replace(/"/g, "");
  if (!raw) return err(428, "PRECONDITION_REQUIRED", "Send the record version in an If-Match header to change this record.");
  if (Number(raw) !== row.version) return versionConflict(row.version as number);
  return null;
}

export const bump = (row: Row, patch: Record<string, unknown>) => Object.assign(row, patch, { version: (row.version as number) + 1, updated_at: nowIso() });

export const portalRoutes: Route[] = [
  // ----- documents (M5) -----
  route("GET", "/api/v1/documents/", (c) => {
    const sess = c.session!;
    const q = (c.query.get("search") ?? "").toLowerCase();
    const list = mine(sess, documents(sess.world)).filter((d) => {
      const role = roleIn(sess, String(d.organization))!;
      if (feature(sess, String(d.organization), "M5-01", false)) return false;
      if (GUESTS.has(role) && (!d.shared_with_guests || d.is_confidential)) return false;
      return !q || `${d.title} ${d.document_number}`.toLowerCase().includes(q);
    });
    return page(list, c.query);
  }),
  route("POST", "/api/v1/documents/{id}/stamp/", (c) => {
    const sess = c.session!;
    const d = mine(sess, documents(sess.world)).find((x) => x.id === prm(c, "id"));
    if (!d) return err(404, "NOT_FOUND", "Not found.");
    const denial = feature(sess, String(d.organization), "M5-07", true);
    if (denial) return denial;
    if (!["APPROVED", "REJECTED", "IN_REVISION"].includes(s(c, "stamp"))) return { status: 400, body: { errors: [{ code: "INVALID", message: "Invalid stamp.", field: "stamp" }] } };
    Object.assign(d, { stamp: s(c, "stamp"), stamped_at: nowIso(), status: s(c, "stamp") === "APPROVED" ? "APPROVED" : "REVIEW", updated_at: nowIso() });
    audit(sess, "document.stamped", String(d.organization), "document", String(d.id), { stamp: s(c, "stamp") });
    return ok(d);
  }),

  // ----- discussions (M7) -----
  route("GET", "/api/v1/discussions/", (c) => {
    const sess = c.session!;
    const list = mine(sess, discussions(sess.world)).filter((d) => !feature(sess, String(d.organization), "M7-02", false));
    const q = (c.query.get("search") ?? "").toLowerCase();
    return page(list.filter((d) => !q || String(d.title).toLowerCase().includes(q)), c.query);
  }),
  route("POST", "/api/v1/discussions/", (c) => {
    const sess = c.session!;
    const project = sess.world.projects.find((p) => p.id === s(c, "project"));
    if (!project) return fieldErrors({ project: "Projet introuvable." });
    const denial = feature(sess, project.org, "M7-02", true);
    if (denial) return denial;
    if (!s(c, "title").trim()) return fieldErrors({ title: "Ce champ ne peut être vide." });
    const row = { id: newId("dis"), title: s(c, "title"), entity_type: "", entity_id: "", is_closed: false, project: project.id, organization: project.org, created_by: me(sess).id, comment_count: 0, created_at: nowIso(), updated_at: nowIso() };
    discussions(sess.world).unshift(row);
    return ok({ project: project.id, title: row.title }, 201);
  }),
  route("POST", "/api/v1/discussions/{id}/close/", (c) => {
    const sess = c.session!;
    const d = mine(sess, discussions(sess.world)).find((x) => x.id === prm(c, "id"));
    if (!d) return err(404, "NOT_FOUND", "Not found.");
    const denial = feature(sess, String(d.organization), "M7-02", true);
    if (denial) return denial;
    if (d.created_by !== me(sess).id && roleIn(sess, String(d.organization)) !== "CP") return denied("PERMISSION_DENIED", "Only the creator or the project manager can close this discussion.");
    Object.assign(d, { is_closed: true, updated_at: nowIso() });
    return ok(d);
  }),
  route("GET", "/api/v1/comments/", (c) => {
    const sess = c.session!;
    const id = c.query.get("discussion") ?? c.query.get("discussion_id") ?? "";
    const d = mine(sess, discussions(sess.world)).find((x) => x.id === id);
    if (!d) return page([], c.query);
    const denial = feature(sess, String(d.organization), "M7-02", false);
    if (denial) return denial;
    return page(comments(sess.world).filter((x) => x.discussion === id).map(commentJson), c.query);
  }),
  route("POST", "/api/v1/comments/", (c) => {
    const sess = c.session!;
    const d = mine(sess, discussions(sess.world)).find((x) => x.id === s(c, "discussion"));
    if (!d) return fieldErrors({ discussion: "Discussion not found." });
    if (d.is_closed) return fieldErrors({ discussion: "Cette discussion est close." });
    const denial = feature(sess, String(d.organization), "M7-02", true);
    if (denial) return denial;
    if (!s(c, "content").trim()) return fieldErrors({ content: "Ce champ ne peut être vide." });
    comments(sess.world).push({ id: newId("cm"), discussion: d.id, author: me(sess).id, content: s(c, "content"), parent: null, created_at: nowIso() });
    d.comment_count = (d.comment_count as number) + 1;
    d.updated_at = nowIso();
    return ok({ content: s(c, "content"), parent: null }, 201);
  }),

  // ----- invoices (M6-01 write, M6-03 approve/pay as in apps/finance) -----
  route("GET", "/api/v1/invoices/", (c) => {
    const sess = c.session!;
    const status = c.query.get("status");
    const list = mine(sess, invoices(sess.world)).filter((r) => visibleInvoice(sess, r) && (!status || r.status === status));
    return page(list, c.query);
  }),
  route("POST", "/api/v1/invoices/", (c) => {
    const sess = c.session!;
    const org = s(c, "organization");
    const denial = feature(sess, org, "M6-01", true);
    if (denial) return denial;
    const list = invoices(sess.world);
    if (list.some((r) => r.organization === org && r.invoice_number === s(c, "invoice_number"))) return fieldErrors({ invoice_number: "Ce numéro de facture existe déjà." });
    const role = roleIn(sess, org);
    const row = inv(newId("fa"), s(c, "invoice_number"), s(c, "invoice_type") || "outgoing", "draft", "0.00", "0.00", role === "FOU" ? "sup-fou" : role === "STR" ? "sup-str" : null);
    Object.assign(row, { invoice_date: s(c, "invoice_date"), due_date: s(c, "due_date"), project: s(c, "project") || null, notes: s(c, "notes"), organization: org, created_at: nowIso() });
    list.unshift(row);
    audit(sess, "invoice.created", org, "invoice", String(row.id));
    return ok(row, 201);
  }),
  route("PATCH", "/api/v1/invoices/{id}/", (c) => {
    const sess = c.session!;
    const r = mine(sess, invoices(sess.world)).find((x) => x.id === prm(c, "id") && visibleInvoice(sess, x));
    if (!r) return err(404, "NOT_FOUND", "Not found.");
    const denial = feature(sess, String(r.organization), "M6-01", true) ?? ifMatchCheck(c, r);
    if (denial) return denial;
    bump(r, { notes: s(c, "notes") });
    return { ...ok(r), headers: { ETag: `"${r.version}"` } };
  }),
  ...(["submit", "approve", "cancel", "pay"] as const).map((action) =>
    route("POST", `/api/v1/invoices/{id}/${action}/`, (c) => {
      const sess = c.session!;
      const r = mine(sess, invoices(sess.world)).find((x) => x.id === prm(c, "id") && visibleInvoice(sess, x));
      if (!r) return err(404, "NOT_FOUND", "Not found.");
      const denial = feature(sess, String(r.organization), action === "approve" || action === "pay" ? "M6-03" : "M6-01", true);
      if (denial) return denial;
      const allowed: Record<string, string[]> = { submit: ["draft"], approve: ["submitted"], cancel: ["draft", "submitted"], pay: ["approved", "partially_paid", "overdue"] };
      if (!allowed[action]!.includes(String(r.status))) return { status: 400, body: { errors: [{ code: "INVALID", message: `Transition impossible depuis l'état « ${r.status} ».`, field: null }] } };
      if (action === "pay") {
        const total = Number(r.total_amount);
        const paid = Number(r.amount_paid) + Number(s(c, "amount") || total - Number(r.amount_paid));
        if (paid > total) return fieldErrors({ amount: "Le montant dépasse le solde de la facture." });
        bump(r, { amount_paid: paid.toFixed(2), status: paid >= total ? "paid" : "partially_paid", payment_reference: s(c, "payment_reference"), paid_at: paid >= total ? nowIso() : null });
      } else {
        bump(r, { status: { submit: "submitted", approve: "approved", cancel: "cancelled" }[action], [`${action === "submit" ? "submitted" : action === "approve" ? "approved" : "cancelled"}_at`]: nowIso() });
      }
      audit(sess, `invoice.${action}`, String(r.organization), "invoice", String(r.id));
      return ok(r);
    }),
  ),

  // ----- work statements (M6-02) -----
  route("GET", "/api/v1/work-situations/", (c) => {
    const sess = c.session!;
    const list = mine(sess, situations(sess.world)).filter((r) => !feature(sess, String(r.organization), "M6-02", false));
    return page(list, c.query);
  }),
  route("POST", "/api/v1/work-situations/", (c) => {
    const sess = c.session!;
    const project = sess.world.projects.find((p) => p.id === s(c, "project"));
    if (!project) return fieldErrors({ project: "Projet introuvable." });
    const denial = feature(sess, project.org, "M6-02", true);
    if (denial) return denial;
    const list = situations(sess.world);
    const previous = list.filter((r) => r.project === project.id && r.status !== "cancelled").reduce((m, r) => Math.max(m, Number(r.cumulative_amount)), 0);
    const cumulative = Number(s(c, "cumulative_amount"));
    if (cumulative < previous) return fieldErrors({ cumulative_amount: "Le cumul ne peut pas être inférieur à la situation précédente." });
    const period = cumulative - previous;
    const pct = Number(s(c, "retention_percent") || "5");
    const retention = (period * pct) / 100;
    const row = { id: newId("ws"), created_at: nowIso(), updated_at: nowIso(), version: 1, situation_number: `SIT-2026-${String(list.length + 11).padStart(3, "0")}`, period_start: s(c, "period_start"), period_end: s(c, "period_end"), cumulative_amount: cumulative.toFixed(2), current_period_amount: period.toFixed(2), retention_percent: pct.toFixed(2), retention_amount: retention.toFixed(2), net_amount_due: (period - retention).toFixed(2), status: "draft", submitted_at: null, paid_at: null, retention_released_at: null, cancelled_at: null, project: project.id, organization: project.org, approved_by: null };
    list.unshift(row);
    return ok(row, 201);
  }),
  ...(["submit", "approve", "pay"] as const).map((action) =>
    route("POST", `/api/v1/work-situations/{id}/${action}/`, (c) => {
      const sess = c.session!;
      const r = mine(sess, situations(sess.world)).find((x) => x.id === prm(c, "id"));
      if (!r) return err(404, "NOT_FOUND", "Not found.");
      const denial = feature(sess, String(r.organization), "M6-02", true);
      if (denial) return denial;
      const from: Record<string, string> = { submit: "draft", approve: "submitted", pay: "approved" };
      if (r.status !== from[action]) return { status: 400, body: { errors: [{ code: "INVALID", message: `Transition impossible depuis l'état « ${r.status} ».`, field: null }] } };
      if (action === "approve" && GUESTS.has(roleIn(sess, String(r.organization)) ?? "")) return denied("PERMISSION_DENIED", "A work statement is approved by the contractor.");
      bump(r, { status: { submit: "submitted", approve: "approved", pay: "paid" }[action] });
      audit(sess, `work_situation.${action}`, String(r.organization), "work_situation", String(r.id));
      return ok(r);
    }),
  ),

  // ----- purchase orders (M6-03) -----
  route("GET", "/api/v1/purchase-orders/", (c) => {
    const sess = c.session!;
    const list = mine(sess, orders(sess.world)).filter((r) => {
      const role = roleIn(sess, String(r.organization));
      if (role === "FOU") return r.supplier === "sup-fou";
      return !feature(sess, String(r.organization), "M6-03", false);
    });
    return page(list, c.query);
  }),
  route("POST", "/api/v1/purchase-orders/{id}/approve/", (c) => {
    const sess = c.session!;
    const r = mine(sess, orders(sess.world)).find((x) => x.id === prm(c, "id"));
    if (!r) return err(404, "NOT_FOUND", "Not found.");
    const denial = feature(sess, String(r.organization), "M6-03", true);
    if (denial) return denial;
    if (!["submitted", "pending_second_approval"].includes(String(r.status))) return { status: 400, body: { errors: [{ code: "INVALID", message: "Ce bon de commande n'attend pas d'approbation.", field: null }] } };
    bump(r, { status: "approved", approved_at: nowIso(), approved_by: me(sess).id });
    audit(sess, "purchase_order.approved", String(r.organization), "purchase_order", String(r.id));
    return ok(r);
  }),

  // ----- payments (M6-09) -----
  route("GET", "/api/v1/payments/", (c) => {
    const sess = c.session!;
    return page(mine(sess, payments(sess.world)).filter((r) => !feature(sess, String(r.organization), "M6-09", false)), c.query);
  }),
  route("GET", "/api/v1/payments/{id}/receipt-pdf/", (c) => {
    const sess = c.session!;
    const r = mine(sess, payments(sess.world)).find((x) => x.id === prm(c, "id"));
    if (!r) return err(404, "NOT_FOUND", "Not found.");
    return feature(sess, String(r.organization), "M6-09", false) ?? { status: 200, body: "%PDF-1.4 mock receipt", headers: { "content-type": "application/pdf" } };
  }),
];
