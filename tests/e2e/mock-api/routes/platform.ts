/** Phase C endpoints, platform side (Super Admin console). Sub-role checks mirror apps/core/rbac.py. */
import { type Ctx, denied, err, fieldErrors, newId, noContent, nowIso, ok, page, type Reply, route, type Route } from "../kit.ts";
import { CATALOG, type Row, type World } from "../world.ts";
import { audit } from "./admin.ts";
import { me } from "./core.ts";

const CAPS: Record<string, string[] | "*"> = {
  platform_owner: "*",
  finance_manager: ["payments", "refunds", "proformas", "coupons", "orgs"],
  support_agent: ["devices", "orgs"],
  content_moderator: [],
  release_manager: ["releases"],
  analyst: [],
  sales: [],
};

/** null when allowed, otherwise the denial reply. */
function staff(c: Ctx, capability: string): Reply | null {
  const role = me(c.session!).platform_role;
  if (!role) return denied("PERMISSION_DENIED", "Platform administrator access is required.");
  const caps = CAPS[role] ?? [];
  if (caps === "*" || caps.includes(capability)) return null;
  return denied("PERMISSION_DENIED", "Your platform role does not permit this operation.");
}

const prm = (c: Ctx, k: string): string => c.params[k] ?? "";
const s = (c: Ctx, k: string) => (typeof c.body[k] === "string" ? (c.body[k] as string) : "");

function rows(w: World, key: string, init: () => Row[]): Row[] {
  w.rows[key] ??= init();
  return w.rows[key]!;
}

const ORG_WOURI = "22222222-2222-4222-8222-222222222222";

const transactions = (w: World) =>
  rows(w, "p:transactions", () =>
    [
      ["tx-1", "89000.00", "SUCCESSFUL", "MOBILE_MONEY", "CAMPAY", "BTP Sawa SARL", "CE-2026-0011", true, ""],
      ["tx-2", "25000.00", "FAILED", "MOBILE_MONEY", "CAMPAY", "Immobilière du Wouri", "CE-2026-0007", false, "Solde insuffisant"],
      ["tx-3", "190000.00", "SUCCESSFUL", "CARD", "GENIUS_PAY", "BTP Sawa SARL", "CE-2026-0010", true, ""],
      ["tx-4", "25000.00", "PENDING", "MOBILE_MONEY", "DIGITALIST_PAY", "Bâtisseurs du Nord", "CE-2026-0004", false, ""],
    ].map(([id, amount, status, method, provider, org, ref, rec, fail], i) => ({
      id: String(id),
      amount,
      currency: "XAF",
      status,
      status_v5: status,
      payment_method: method,
      provider,
      checkout_url: "https://checkout.mock.test/",
      customer_country: "CM",
      refunded_amount: "0.00",
      is_reconciled: rec,
      organization_name: org,
      invoice_reference: ref,
      failure_reason: fail,
      initiated_at: new Date(Date.UTC(2026, 11, 5 - i, 9)).toISOString(),
      completed_at: null,
      attempts: 1,
    })),
  );

const refunds = (w: World) =>
  rows(w, "p:refunds", () => [
    { id: "rf-1", payment: "tx-1", provider: "CAMPAY", provider_refund_id: "", amount: "89000.00", currency: "XAF", reason: "Double paiement de la facture CE-2026-0011", status: "pending_second_approval", detail: "", requested_by: "u-other", requires_second_approval: true, second_approved_by: null, second_approved_at: null, completed_at: null, created_at: "2026-12-04T10:00:00Z" },
    { id: "rf-2", payment: "tx-3", provider: "GENIUS_PAY", provider_refund_id: "", amount: "40000.00", currency: "XAF", reason: "Geste commercial après incident", status: "manual_required", detail: "Le prestataire ne permet pas le remboursement automatique.", requested_by: "u-other", requires_second_approval: false, second_approved_by: null, second_approved_at: null, completed_at: null, created_at: "2026-12-03T10:00:00Z" },
  ]);

const releases = (w: World) =>
  rows(w, "p:releases", () => [
    { id: "rel-1", version: "1.4.2", platform: "windows", channel: "stable", download_url: "https://downloads.example.cm/ConstructEase-1.4.2.msix", sha256: "a".repeat(64), size_bytes: 98_000_000, min_supported_version: "1.2.0", changelog_fr: "Corrections", changelog_en: "Fixes", signature: "sig", published_at: "2026-11-20T08:00:00Z", revoked_at: null, created_at: "2026-11-19T08:00:00Z" },
    { id: "rel-2", version: "1.4.2", platform: "linux", channel: "beta", download_url: "https://downloads.example.cm/ConstructEase-1.4.2.AppImage", sha256: "b".repeat(64), size_bytes: 101_000_000, min_supported_version: "", changelog_fr: "Bêta Linux", changelog_en: "Linux beta", signature: "sig", published_at: null, revoked_at: null, created_at: "2026-11-25T08:00:00Z" },
  ]);

export const platformRoutes: Route[] = [
  // ----- payments -----
  route("GET", "/api/v1/payments/platform/transactions/", (c) => {
    const d = staff(c, "payments");
    if (d) return d;
    const q = (c.query.get("search") ?? "").toLowerCase();
    return page(transactions(c.session!.world).filter((t) => !q || `${t.invoice_reference} ${t.organization_name}`.toLowerCase().includes(q)), c.query);
  }),
  route("GET", "/api/v1/payments/platform/health/", (c) => staff(c, "payments") ?? ok({ providers: { CAMPAY: "up", GENIUS_PAY: "up", DIGITALIST_PAY: "degraded" }, webhooks_backlog: 2 })),
  route("GET", "/api/v1/payments/refunds/", (c) => staff(c, "refunds") ?? page(refunds(c.session!.world), c.query)),
  route("POST", "/api/v1/payments/refunds/{id}/second-approve/", (c) => {
    const d = staff(c, "refunds");
    if (d) return d;
    const r = refunds(c.session!.world).find((x) => x.id === prm(c, "id"));
    if (!r) return err(404, "NOT_FOUND", "Refund not found.");
    if (r.requested_by === me(c.session!).id) return err(400, "SAME_APPROVER", "La seconde approbation doit venir d'une autre personne.");
    if (r.status !== "pending_second_approval") return err(400, "INVALID_STATE", "Ce remboursement n'attend pas de seconde approbation.");
    Object.assign(r, { status: "processing", second_approved_by: me(c.session!).id, second_approved_at: nowIso() });
    audit(c.session!, "refund.second_approved", null, "refund", r.id);
    return ok(r);
  }),
  route("POST", "/api/v1/payments/refunds/{id}/complete/", (c) => {
    const d = staff(c, "refunds");
    if (d) return d;
    const r = refunds(c.session!.world).find((x) => x.id === prm(c, "id"));
    if (!r) return err(404, "NOT_FOUND", "Refund not found.");
    if (!s(c, "provider_refund_id")) return fieldErrors({ provider_refund_id: "Ce champ est obligatoire." });
    Object.assign(r, { status: "succeeded", provider_refund_id: s(c, "provider_refund_id"), completed_at: nowIso() });
    audit(c.session!, "refund.completed", null, "refund", r.id);
    return ok(r);
  }),
  route("GET", "/api/v1/payments/platform/kill-switches/", (c) =>
    staff(c, "payments") ?? page(rows(c.session!.world, "p:switches", () => [{ id: "ks-1", provider: "DIGITALIST_PAY", method: "", country: "", organization: null, is_active: true, reason: "Incident fournisseur en cours d'analyse", expires_at: null, activated_by: "u-sa", created_at: "2026-12-05T06:00:00Z" }]), c.query),
  ),
  route("POST", "/api/v1/payments/platform/kill-switches/", (c) => {
    const d = staff(c, "payments");
    if (d) return d;
    if (s(c, "reason").length < 10) return fieldErrors({ reason: "Motif trop court." });
    const row = { id: newId("ks"), provider: s(c, "provider"), method: s(c, "method"), country: s(c, "country"), organization: null, is_active: true, reason: s(c, "reason"), expires_at: s(c, "expires_at") || null, activated_by: me(c.session!).id, created_at: nowIso() };
    rows(c.session!.world, "p:switches", () => []).unshift(row);
    audit(c.session!, "payment_kill_switch.created", null, "kill_switch", row.id);
    return ok(row, 201);
  }),
  route("PATCH", "/api/v1/payments/platform/kill-switches/{id}/", (c) => {
    const d = staff(c, "payments");
    if (d) return d;
    const row = rows(c.session!.world, "p:switches", () => []).find((x) => x.id === prm(c, "id"));
    if (!row) return err(404, "NOT_FOUND", "Not found.");
    if (typeof c.body.is_active === "boolean") row.is_active = c.body.is_active;
    return ok(row);
  }),

  // ----- proformas -----
  route("GET", "/api/v1/platform/proformas/", (c) => {
    const d = staff(c, "proformas");
    if (d) return d;
    const list = rows(c.session!.world, "p:proformas", () => [
      { id: "pf-1", number: "PF-2026-0031", organization: ORG_WOURI, plan_code: "PLAN_PROFESSIONNEL", billing_cycle: "YEARLY", periods: 1, unit_amount: "890000.00", amount: "890000.00", currency: "XAF", method: "BANK_TRANSFER", status: "PROOF_SUBMITTED", language: "fr", purchase_order_reference: "BC-778", billing_name: "Immobilière du Wouri", billing_address: "Douala", billing_tax_id: "M0987", valid_until: "2026-12-31", amount_received: null, first_approved_at: null, second_approved_at: null, rejection_reason: "", proofs: [] },
    ]);
    const status = c.query.get("status");
    return page(list.filter((p) => !status || p.status === status), c.query);
  }),
  route("POST", "/api/v1/platform/proformas/{id}/validate/", (c) => {
    const d = staff(c, "proformas");
    if (d) return d;
    const p = rows(c.session!.world, "p:proformas", () => []).find((x) => x.id === prm(c, "id"));
    if (!p) return err(404, "NOT_FOUND", "Not found.");
    if (!/^\d+(\.\d{1,2})?$/.test(s(c, "amount_received"))) return fieldErrors({ amount_received: "Montant invalide." });
    Object.assign(p, { status: "AWAITING_SECOND_APPROVAL", amount_received: s(c, "amount_received"), first_approved_at: nowIso() });
    return ok(p);
  }),
  route("POST", "/api/v1/platform/proformas/{id}/reject/", (c) => {
    const d = staff(c, "proformas");
    if (d) return d;
    const p = rows(c.session!.world, "p:proformas", () => []).find((x) => x.id === prm(c, "id"));
    if (!p) return err(404, "NOT_FOUND", "Not found.");
    Object.assign(p, { status: "REJECTED", rejection_reason: s(c, "reason") });
    return ok(p);
  }),

  // ----- coupons -----
  route("GET", "/api/v1/platform/coupons/", (c) =>
    staff(c, "coupons") ??
    page(rows(c.session!.world, "p:coupons", () => [{ id: "cp-1", code: "BATIR2026", kind: "PROMO", description: "Lancement 2026", percent_off: "20.00", free_days: null, duration_months: 3, max_redemptions: 100, redeemed_count: 12, valid_from: null, valid_until: "2026-12-31T23:59:59Z", plan_codes: [], owner_organization: null, is_active: true, created_at: "2026-01-01T00:00:00Z" }]), c.query),
  ),
  route("POST", "/api/v1/platform/coupons/", (c) => {
    const d = staff(c, "coupons");
    if (d) return d;
    const list = rows(c.session!.world, "p:coupons", () => []);
    if (list.some((x) => x.code === s(c, "code"))) return fieldErrors({ code: "Ce code existe déjà." });
    const row = { id: newId("cp"), redeemed_count: 0, is_active: true, created_at: nowIso(), valid_from: null, plan_codes: [], owner_organization: null, free_days: null, duration_months: null, max_redemptions: null, valid_until: null, percent_off: null, ...c.body } as Row;
    list.unshift(row);
    audit(c.session!, "coupon.created", null, "coupon", row.id);
    return ok(row, 201);
  }),
  route("PATCH", "/api/v1/platform/coupons/{id}/", (c) => {
    const d = staff(c, "coupons");
    if (d) return d;
    const row = rows(c.session!.world, "p:coupons", () => []).find((x) => x.id === prm(c, "id"));
    if (!row) return err(404, "NOT_FOUND", "Not found.");
    Object.assign(row, c.body);
    return ok(row);
  }),

  // ----- releases -----
  route("GET", "/api/v1/platform/releases/", (c) => staff(c, "releases") ?? page(releases(c.session!.world), c.query)),
  route("POST", "/api/v1/platform/releases/", (c) => {
    const d = staff(c, "releases");
    if (d) return d;
    if (releases(c.session!.world).some((r) => r.version === s(c, "version") && r.platform === s(c, "platform") && r.channel === (s(c, "channel") || "stable"))) {
      return fieldErrors({ version: "Cette version existe déjà pour cette plateforme et ce canal." });
    }
    const row = { id: newId("rel"), signature: "sig-mock", published_at: null, revoked_at: null, created_at: nowIso(), channel: "stable", min_supported_version: "", changelog_fr: "", changelog_en: "", ...c.body } as Row;
    releases(c.session!.world).unshift(row);
    audit(c.session!, "release.created", null, "release_manifest", row.id);
    return ok(row, 201);
  }),
  route("POST", "/api/v1/platform/releases/{id}/publish/", (c) => {
    const d = staff(c, "releases");
    if (d) return d;
    const r = releases(c.session!.world).find((x) => x.id === prm(c, "id"));
    if (!r) return err(404, "NOT_FOUND", "Not found.");
    r.published_at = nowIso();
    audit(c.session!, "release.published", null, "release_manifest", r.id);
    return ok(r);
  }),
  route("POST", "/api/v1/platform/releases/{id}/revoke/", (c) => {
    const d = staff(c, "releases");
    if (d) return d;
    const r = releases(c.session!.world).find((x) => x.id === prm(c, "id"));
    if (!r) return err(404, "NOT_FOUND", "Not found.");
    r.revoked_at = nowIso();
    audit(c.session!, "release.revoked", null, "release_manifest", r.id);
    return ok(r);
  }),

  // ----- features, overrides, devices -----
  route("PATCH", "/api/v1/platform/features/{feature_id}/availability/", (c) => {
    const d = staff(c, "features");
    if (d) return d;
    const id = prm(c, "feature_id");
    if (!CATALOG.some((f) => f.id === id)) return err(404, "NOT_FOUND", "Unknown feature.");
    // Shared data: the kill switch applies to every organization's effective feature map.
    for (const o of c.session!.world.orgs) {
      o.killed = c.body.temporarily_unavailable ? [...new Set([...o.killed, id])] : o.killed.filter((k) => k !== id);
    }
    audit(c.session!, "feature.availability_changed", null, "feature", id, { unavailable: !!c.body.temporarily_unavailable });
    return ok({ feature_id: id, temporarily_unavailable: !!c.body.temporarily_unavailable, note_fr: s(c, "note_fr"), note_en: s(c, "note_en") });
  }),
  route("GET", "/api/v1/platform/entitlement-overrides/", (c) => staff(c, "overrides") ?? page(rows(c.session!.world, "p:overrides", () => []), c.query)),
  route("POST", "/api/v1/platform/entitlement-overrides/", (c) => {
    const d = staff(c, "overrides");
    if (d) return d;
    if (!c.session!.world.orgs.some((o) => o.id === s(c, "organization"))) return fieldErrors({ organization: "Organisation inconnue." });
    const row = { id: newId("ov"), is_active: true, created_at: nowIso(), feature_id: "", metric_key: "", grant_access: null, limit_override: null, expires_at: null, ...c.body } as Row;
    rows(c.session!.world, "p:overrides", () => []).unshift(row);
    audit(c.session!, "entitlement_override.created", s(c, "organization"), "override", row.id);
    return ok(row, 201);
  }),
  route("DELETE", "/api/v1/platform/entitlement-overrides/{id}/", (c) => {
    const d = staff(c, "overrides");
    if (d) return d;
    const list = rows(c.session!.world, "p:overrides", () => []);
    const i = list.findIndex((x) => x.id === prm(c, "id"));
    if (i < 0) return err(404, "NOT_FOUND", "Not found.");
    list.splice(i, 1);
    return noContent();
  }),
  route("POST", "/api/v1/platform/licensing/devices/{id}/revoke/", (c) => {
    const d = staff(c, "devices");
    if (d) return d;
    const w = c.session!.world;
    const dev = Object.entries(w.rows)
      .filter(([k]) => k.startsWith("devices:"))
      .flatMap(([, v]) => v)
      .find((x) => x.id === prm(c, "id"));
    if (!dev) return err(404, "NOT_FOUND", "Device not found.");
    Object.assign(dev, { is_active: false, revoked_at: nowIso(), revocation_reason: s(c, "reason") });
    audit(c.session!, "device.revoked_by_platform", null, "license_device", dev.id);
    return ok(dev);
  }),

  // ----- deletion requests, backups -----
  route("GET", "/api/v1/account/platform/deletion-requests/", (c) =>
    staff(c, "deletions") ??
    page(rows(c.session!.world, "p:deletions", () => [{ id: "del-1", user: "u-old", reason: "Je n'utilise plus le service.", status: "pending", requested_at: "2026-12-01T09:00:00Z", resolved_at: null, resolution_note: "" }]), c.query),
  ),
  route("POST", "/api/v1/account/platform/deletion-requests/{id}/resolve/", (c) => {
    const d = staff(c, "deletions");
    if (d) return d;
    const r = rows(c.session!.world, "p:deletions", () => []).find((x) => x.id === prm(c, "id"));
    if (!r) return err(404, "NOT_FOUND", "Not found.");
    Object.assign(r, { status: s(c, "status"), resolution_note: s(c, "note"), resolved_at: nowIso() });
    audit(c.session!, "deletion_request.resolved", null, "deletion_request", r.id, { status: s(c, "status") });
    return ok(r);
  }),
  route("GET", "/api/v1/backups/", (c) =>
    staff(c, "backups") ??
    page(
      rows(c.session!.world, "p:backups", () => [
        { id: "bk-1", kind: "scheduled", status: "success", database_name: "constructease", storage_backend: "s3", size_bytes_raw: 2_400_000_000, size_bytes_compressed: 610_000_000, compression_ratio: 3.9, checksum_sha256: "c".repeat(64), is_encrypted: true, started_at: "2026-12-06T01:00:00Z", finished_at: "2026-12-06T01:07:00Z", duration_seconds: 420, retained: true, error_message: "", created_at: "2026-12-06T01:00:00Z" },
        { id: "bk-2", kind: "scheduled", status: "failed", database_name: "constructease", storage_backend: "s3", size_bytes_raw: 0, size_bytes_compressed: 0, compression_ratio: 0, checksum_sha256: "", is_encrypted: true, started_at: "2026-12-05T01:00:00Z", finished_at: "2026-12-05T01:01:00Z", duration_seconds: 60, retained: false, error_message: "Stockage indisponible", created_at: "2026-12-05T01:00:00Z" },
      ]),
      c.query,
    ),
  ),
  route("GET", "/api/v1/backups/status/", (c) => staff(c, "backups") ?? ok({ last_success_at: "2026-12-06T01:07:00Z", next_run_at: "2026-12-07T01:00:00Z", replication: "ok", retention_days: 30 })),
  route("POST", "/api/v1/backups/", (c) => {
    const d = staff(c, "backups");
    if (d) return d;
    const row = { id: newId("bk"), kind: "manual", status: "pending", database_name: "constructease", storage_backend: "s3", size_bytes_raw: 0, size_bytes_compressed: 0, compression_ratio: 0, checksum_sha256: "", is_encrypted: true, started_at: null, finished_at: null, duration_seconds: null, retained: true, error_message: "", created_at: nowIso() };
    rows(c.session!.world, "p:backups", () => []).unshift(row);
    audit(c.session!, "backup.requested", null, "backup", row.id);
    return ok(row, 201);
  }),
];

