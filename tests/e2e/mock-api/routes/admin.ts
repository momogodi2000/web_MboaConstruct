/** Phase C endpoints, organization side: profile, members, invitations, roles, policy, devices, billing, audit. */
import { type Ctx, denied, err, fieldErrors, newId, noContent, nowIso, ok, page, type Reply, route, type Route, type Session, versionConflict } from "../kit.ts";
import { PLAN_RANK, type Person, type Row, type World } from "../world.ts";
import { me } from "./core.ts";

export const ROLE_NAMES: Record<string, string> = {
  AO: "Administrateur d'organisation",
  CP: "Chef de projet",
  ING: "Ingénieur",
  FIN: "Finance",
  DOC: "Contrôleur documentaire",
  TEC: "Technicien",
  CLI: "Client",
  FOU: "Fournisseur",
  STR: "Sous-traitant",
};

export function roleJson(key: string, w?: World, org?: string) {
  const custom = org && w ? (w.rows[`roles:${org}`] ?? []).find((r) => r.key === key) : undefined;
  if (custom) return custom;
  return {
    id: `role-${key}`,
    key,
    name: ROLE_NAMES[key] ?? key,
    code: key,
    default_seat_type: ["CLI", "FOU", "STR"].includes(key) ? "guest" : key === "TEC" ? "light" : "full",
    is_system: true,
    is_desktop_allowed: !["AO", "SA"].includes(key),
    is_portal_only: ["AO", "SA"].includes(key),
    capabilities: [],
  };
}

const orgName = (w: World, id: string) => w.orgs.find((o) => o.id === id)?.name ?? id;

/** Appends to the immutable audit trail of the mock (read back by GET /audit/). */
export function audit(s: Session, action: string, org: string | null, objectType: string, objectId: string, metadata: Record<string, unknown> = {}) {
  const w = s.world;
  (w.rows.audit ??= []).unshift({
    id: newId("audit"),
    action,
    actor: me(s).id,
    actor_email: s.email,
    organization: org,
    organization_name: org ? orgName(w, org) : "",
    object_type: objectType,
    object_id: objectId,
    request_id: newId("req"),
    source_ip: "127.0.0.1",
    metadata,
    created_at: nowIso(),
  });
}

export function members(w: World, org: string): Row[] {
  const key = `members:${org}`;
  w.rows[key] ??= w.people
    .filter((p) => p.memberships.some((m) => m.org === org))
    .map((p) => {
      const m = p.memberships.find((x) => x.org === org)!;
      return {
        id: `mem-${p.id}-${org.slice(0, 4)}`,
        user: { id: p.id, email: p.email, first_name: p.first_name, last_name: p.last_name },
        role: roleJson(m.role),
        seat_type: m.seat.toLowerCase(),
        is_billing_owner: m.role === "AO",
        status: "active",
        created_at: "2026-02-01T08:00:00Z",
        updated_at: "2026-02-01T08:00:00Z",
        version: 1,
      };
    });
  return w.rows[key]!;
}

/** The caller must hold the AO role in the organization (or be platform staff for reads). */
function adminOf(c: Ctx, org: string, allowPlatform = false): Reply | null {
  const s = c.session!;
  const p = me(s);
  if (allowPlatform && p.platform_role) return null;
  const m = p.memberships.find((x) => x.org === org);
  if (!m) return err(404, "NOT_FOUND", "Organization not found.");
  if (m.role !== "AO") return denied("PERMISSION_DENIED", "Organization administration is reserved to the organization administrator.");
  return null;
}

function memberOf(c: Ctx, org: string): Reply | null {
  const p = me(c.session!);
  if (p.platform_role) return null;
  return p.memberships.some((x) => x.org === org) ? null : err(404, "NOT_FOUND", "Organization not found.");
}

function profiles(w: World): Row[] {
  w.rows.orgProfiles ??= w.orgs.map((o) => ({
    id: o.id,
    name: o.name,
    slug: o.name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
    country: "CM",
    currency: "XAF",
    legal_name: `${o.name}`,
    address: "Douala, Cameroun",
    phone: "+237233000000",
    email: "contact@example.cm",
    niu: "M012345678901A",
    rccm: "RC/DLA/2020/B/1234",
    logo_storage_key: "",
    parent: null,
    is_active: o.status !== "SUSPENDED",
    created_at: "2026-01-10T08:00:00Z",
    updated_at: "2026-01-10T08:00:00Z",
  }));
  return w.rows.orgProfiles!;
}

function devices(w: World, org: string): Row[] {
  w.rows[`devices:${org}`] ??= [
    { id: "d0000000-0000-4000-8000-000000000001", user: "u-cp", user_email: "cp@demo.cm", label: "PC-CHANTIER-01", platform: "windows", app_version: "1.4.2", last_seen_at: "2026-12-05T17:20:00Z", is_active: true, revoked_at: null, revocation_reason: "", created_at: "2026-03-01T08:00:00Z" },
    { id: "d0000000-0000-4000-8000-000000000002", user: "u-ing", user_email: "ing@demo.cm", label: "ING-LAPTOP", platform: "linux", app_version: "1.4.1", last_seen_at: "2026-12-04T09:00:00Z", is_active: true, revoked_at: null, revocation_reason: "", created_at: "2026-04-01T08:00:00Z" },
  ];
  return w.rows[`devices:${org}`]!;
}

function invoices(w: World, org: string): Row[] {
  const o = w.orgs.find((x) => x.id === org)!;
  w.rows[`invoices:${org}`] ??= [
    { id: "inv-0001", invoice_number: "CE-2026-0011", subscription: "sub-1", plan_name: o.planName, amount: "89000.00", currency: "XAF", status: "PAID", due_date: "2026-11-05", paid_at: "2026-11-03T10:00:00Z", period_start: "2026-11-01T00:00:00Z", period_end: "2026-11-30T23:59:59Z", created_at: "2026-11-01T00:00:00Z" },
    { id: "inv-0002", invoice_number: "CE-2026-0012", subscription: "sub-1", plan_name: o.planName, amount: "89000.00", currency: "XAF", status: "OPEN", due_date: "2026-12-05", paid_at: null, period_start: "2026-12-01T00:00:00Z", period_end: "2026-12-31T23:59:59Z", created_at: "2026-12-01T00:00:00Z" },
  ];
  return w.rows[`invoices:${org}`]!;
}

const PLAN_PRICES: Record<string, [string, string, string]> = {
  PLAN_DECOUVERTE: ["Découverte", "0.00", "0.00"],
  PLAN_ESSENTIEL: ["Essentiel", "25000.00", "250000.00"],
  PLAN_PROFESSIONNEL: ["Professionnel", "89000.00", "890000.00"],
  PLAN_BUSINESS: ["Business", "190000.00", "1900000.00"],
  PLAN_ENTREPRISE: ["Entreprise", "450000.00", "4500000.00"],
};

const prm = (c: Ctx, k: string): string => c.params[k] ?? "";
const bodyStr = (c: Ctx, k: string) => (typeof c.body[k] === "string" ? (c.body[k] as string) : "");

export const adminRoutes: Route[] = [
  route("GET", "/api/v1/organizations/", (c) => {
    const p = me(c.session!);
    const all = profiles(c.session!.world);
    const visible = p.platform_role ? all : all.filter((o) => p.memberships.some((m) => m.org === o.id));
    const q = (c.query.get("search") ?? "").toLowerCase();
    return page(visible.filter((o) => !q || String(o.name).toLowerCase().includes(q)), c.query);
  }),
  route("GET", "/api/v1/organizations/{id}/", (c) => memberOf(c, prm(c, "id")) ?? ok(profiles(c.session!.world).find((o) => o.id === prm(c, "id")))),
  route("PATCH", "/api/v1/organizations/{id}/", (c) => {
    const denial = adminOf(c, prm(c, "id"));
    if (denial) return denial;
    if ("name" in c.body && !bodyStr(c, "name").trim()) return fieldErrors({ name: "Ce champ ne peut être vide." });
    if (bodyStr(c, "email") && !/^[^\s@]+@[^\s@]+$/.test(bodyStr(c, "email"))) return fieldErrors({ email: "Saisissez une adresse e-mail valide." });
    const row = profiles(c.session!.world).find((o) => o.id === prm(c, "id"))!;
    for (const [k, v] of Object.entries(c.body)) if (v !== undefined && k in row) row[k] = v;
    row.updated_at = nowIso();
    const o = c.session!.world.orgs.find((x) => x.id === prm(c, "id"))!;
    o.name = String(row.name);
    audit(c.session!, "organization.updated", o.id, "organization", o.id);
    return ok(row);
  }),

  // ----- members -----
  route("GET", "/api/v1/organizations/{organization_id}/members/", (c) => {
    const denial = memberOf(c, prm(c, "organization_id"));
    if (denial) return denial;
    const q = (c.query.get("search") ?? "").toLowerCase();
    const rows = members(c.session!.world, prm(c, "organization_id")).filter((m) => {
      const u = m.user as Record<string, string>;
      return !q || `${u.email} ${u.first_name} ${u.last_name}`.toLowerCase().includes(q);
    });
    return page(rows, c.query);
  }),
  route("PATCH", "/api/v1/organizations/{organization_id}/members/{membership_id}/", (c) => {
    const org = prm(c, "organization_id");
    const denial = adminOf(c, org);
    if (denial) return denial;
    const w = c.session!.world;
    const row = members(w, org).find((m) => m.id === prm(c, "membership_id"));
    if (!row) return err(404, "NOT_FOUND", "Membership not found.");
    const ifMatch = String(c.headers["if-match"] ?? "").replace(/^W\//, "").replace(/"/g, "");
    if (!ifMatch) return err(428, "PRECONDITION_REQUIRED", "Send the record version in an If-Match header to change this record.");
    if (Number(ifMatch) !== row.version) return versionConflict(row.version as number);
    const key = bodyStr(c, "role");
    const known = Object.keys(ROLE_NAMES).includes(key) || (w.rows[`roles:${org}`] ?? []).some((r) => r.key === key);
    if (!known) return fieldErrors({ role: `Rôle « ${key} » inconnu.` });
    if (row.is_billing_owner) return fieldErrors({ role: "Le propriétaire de facturation ne peut pas changer de rôle." });
    row.role = roleJson(key, w, org);
    row.version = (row.version as number) + 1;
    row.updated_at = nowIso();
    const person = w.people.find((p) => p.id === (row.user as Record<string, string>).id);
    const pm = person?.memberships.find((m) => m.org === org);
    if (pm) pm.role = key;
    audit(c.session!, "membership.role_changed", org, "membership", row.id, { role: key });
    return { ...ok(row), headers: { ETag: `"${row.version}"` } };
  }),
  route("DELETE", "/api/v1/organizations/{organization_id}/members/{membership_id}/", (c) => {
    const org = prm(c, "organization_id");
    const denial = adminOf(c, org);
    if (denial) return denial;
    const w = c.session!.world;
    const list = members(w, org);
    const i = list.findIndex((m) => m.id === prm(c, "membership_id"));
    if (i < 0) return err(404, "NOT_FOUND", "Membership not found.");
    if (list[i]!.is_billing_owner) return err(400, "BILLING_OWNER", "Le propriétaire de facturation ne peut pas être retiré.");
    const removed = list.splice(i, 1)[0]!;
    const person = w.people.find((p) => p.id === (removed.user as Record<string, string>).id);
    if (person) person.memberships = person.memberships.filter((m) => m.org !== org);
    audit(c.session!, "membership.removed", org, "membership", removed.id);
    return noContent();
  }),

  // ----- invitations -----
  route("GET", "/api/v1/organizations/{organization_id}/invitations/", (c) => {
    const org = prm(c, "organization_id");
    const denial = adminOf(c, org);
    if (denial) return denial;
    const rows = c.session!.world.invitations
      .filter((i) => i.organization === org)
      .map((i) => ({ id: i.id, email: i.owner, role: roleJson(String(i.role_key), c.session!.world, org), status: i.status ?? "pending", expires_at: i.expires_at, created_at: i.created_at }));
    return page(rows, c.query);
  }),
  route("POST", "/api/v1/organizations/{organization_id}/invitations/", (c) => {
    const org = prm(c, "organization_id");
    const denial = adminOf(c, org);
    if (denial) return denial;
    const w = c.session!.world;
    const email = bodyStr(c, "email").toLowerCase();
    const role = bodyStr(c, "role");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fieldErrors({ email: "Saisissez une adresse e-mail valide." });
    if (members(w, org).some((m) => (m.user as Record<string, string>).email === email)) return fieldErrors({ email: "Cette personne est déjà membre." });
    if (w.invitations.some((i) => i.organization === org && i.owner === email && (i.status ?? "pending") === "pending")) return fieldErrors({ email: "Une invitation est déjà en attente pour cette adresse." });
    if (!Object.keys(ROLE_NAMES).includes(role) && !(w.rows[`roles:${org}`] ?? []).some((r) => r.key === role)) return fieldErrors({ role: "Rôle inconnu." });
    const id = newId("inv");
    w.invitations.unshift({ id, owner: email, organization: org, organization_name: orgName(w, org), role_name: ROLE_NAMES[role] ?? role, role_key: role, status: "pending", expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(), created_at: nowIso() });
    audit(c.session!, "invitation.created", org, "invitation", id, { email, role });
    return ok({ email, role }, 201);
  }),
  route("POST", "/api/v1/organizations/{organization_id}/invitations/{invitation_id}/revoke/", (c) => {
    const org = prm(c, "organization_id");
    const denial = adminOf(c, org);
    if (denial) return denial;
    const inv = c.session!.world.invitations.find((i) => i.id === prm(c, "invitation_id") && i.organization === org);
    if (!inv) return err(404, "NOT_FOUND", "Invitation not found.");
    inv.status = "revoked";
    audit(c.session!, "invitation.revoked", org, "invitation", inv.id);
    return noContent();
  }),

  // ----- roles -----
  route("GET", "/api/v1/organizations/{organization_id}/roles/", (c) => {
    const org = prm(c, "organization_id");
    const denial = memberOf(c, org);
    if (denial) return denial;
    return ok([...Object.keys(ROLE_NAMES).map((k) => roleJson(k)), ...(c.session!.world.rows[`roles:${org}`] ?? [])]);
  }),
  route("POST", "/api/v1/organizations/{organization_id}/roles/", (c) => {
    const org = prm(c, "organization_id");
    const denial = adminOf(c, org);
    if (denial) return denial;
    const o = c.session!.world.orgs.find((x) => x.id === org)!;
    if ((PLAN_RANK[o.plan] ?? 0) < 4) return denied("PLAN_UPGRADE_REQUIRED", "Les rôles personnalisés nécessitent l'offre Business.", 403, { feature_id: "M1-10" });
    const key = bodyStr(c, "key");
    if (!/^[a-z][a-z0-9_]{2,39}$/.test(key)) return fieldErrors({ key: "Clé invalide." });
    const row = { id: newId("role"), key, name: bodyStr(c, "name"), code: "", default_seat_type: bodyStr(c, "default_seat_type") || "full", is_system: false, is_desktop_allowed: true, is_portal_only: false, capabilities: [] };
    (c.session!.world.rows[`roles:${org}`] ??= []).push(row);
    audit(c.session!, "role.created", org, "role", row.id);
    return ok(row, 201);
  }),
  route("DELETE", "/api/v1/organizations/{organization_id}/roles/{role_id}/", (c) => {
    const org = prm(c, "organization_id");
    const denial = adminOf(c, org);
    if (denial) return denial;
    const list = c.session!.world.rows[`roles:${org}`] ?? [];
    const i = list.findIndex((r) => r.id === prm(c, "role_id"));
    if (i < 0) return err(400, "SYSTEM_ROLE", "Les rôles standards ne peuvent pas être supprimés.");
    list.splice(i, 1);
    return noContent();
  }),

  // ----- security policy -----
  route("GET", "/api/v1/organizations/{organization_id}/security-policy/", (c) => {
    const denial = adminOf(c, prm(c, "organization_id"));
    if (denial) return denial;
    const w = c.session!.world;
    w.rows[`policy:${prm(c, "organization_id")}`] ??= [{ id: "policy", enforce_two_factor: false, session_ttl_hours: 12, min_password_length: 10, require_complex_password: true, updated_at: "2026-06-01T08:00:00Z" }];
    return ok(w.rows[`policy:${prm(c, "organization_id")}`]![0]);
  }),
  route("PATCH", "/api/v1/organizations/{organization_id}/security-policy/", (c) => {
    const org = prm(c, "organization_id");
    const denial = adminOf(c, org);
    if (denial) return denial;
    const o = c.session!.world.orgs.find((x) => x.id === org)!;
    if ((PLAN_RANK[o.plan] ?? 0) < 2) return denied("PLAN_UPGRADE_REQUIRED", "La politique de sécurité nécessite l'offre Essentiel.");
    const ttl = Number(c.body.session_ttl_hours);
    const len = Number(c.body.min_password_length);
    const errors: Record<string, string> = {};
    if (!(ttl >= 1 && ttl <= 720)) errors.session_ttl_hours = "Entre 1 et 720 heures.";
    if (!(len >= 8 && len <= 128)) errors.min_password_length = "Entre 8 et 128 caractères.";
    if (Object.keys(errors).length) return fieldErrors(errors);
    const w = c.session!.world;
    const row = { id: "policy", ...c.body, updated_at: nowIso() } as Row;
    w.rows[`policy:${org}`] = [row];
    audit(c.session!, "security_policy.updated", org, "organization", org);
    return ok(row);
  }),

  // ----- devices -----
  route("GET", "/api/v1/organizations/{org_id}/licensing/devices/", (c) => adminOf(c, prm(c, "org_id")) ?? ok(devices(c.session!.world, prm(c, "org_id")))),
  route("POST", "/api/v1/organizations/{org_id}/licensing/devices/{id}/revoke/", (c) => {
    const denial = adminOf(c, prm(c, "org_id"));
    if (denial) return denial;
    const d = devices(c.session!.world, prm(c, "org_id")).find((x) => x.id === prm(c, "id"));
    if (!d) return err(404, "NOT_FOUND", "Device not found.");
    Object.assign(d, { is_active: false, revoked_at: nowIso(), revocation_reason: bodyStr(c, "reason") });
    audit(c.session!, "device.revoked", prm(c, "org_id"), "license_device", d.id);
    return ok(d);
  }),

  // ----- billing -----
  route("GET", "/api/v1/organizations/{org_id}/subscription/", (c) => {
    const denial = adminOf(c, prm(c, "org_id"), true);
    if (denial) return denial;
    const o = c.session!.world.orgs.find((x) => x.id === prm(c, "org_id"))!;
    const [name, m, y] = PLAN_PRICES[o.plan] ?? ["?", "0", "0"];
    const scheduled = (c.session!.world.rows[`downgrade:${o.id}`] ?? [])[0];
    const cancel = (c.session!.world.rows[`cancel:${o.id}`] ?? [])[0];
    return ok({
      id: "sub-1",
      plan: { id: `plan-${o.plan}`, name, code: o.plan, description: "", price_monthly: m, price_yearly: y, currency: "XAF", features: [] },
      status: cancel ? "CANCELLED" : o.status,
      billing_cycle: "MONTHLY",
      trial_ends_at: null,
      current_period_start: "2026-12-01T00:00:00Z",
      current_period_end: "2026-12-31T23:59:59Z",
      cancelled_at: cancel ? cancel.at : null,
      cancellation_reason: cancel ? cancel.reason : "",
      grace_period_ends_at: o.status === "PAST_DUE" || o.status === "GRACE_PERIOD" ? "2026-12-20T23:59:59Z" : null,
      read_only_ends_at: o.status === "READ_ONLY" ? "2027-01-31T23:59:59Z" : null,
      scheduled_plan_code: scheduled ? scheduled.plan_code : "",
      scheduled_billing_cycle: scheduled ? scheduled.billing_cycle : "",
      scheduled_at: scheduled ? "2026-12-31T23:59:59Z" : null,
      bonus_days_pending: 0,
    });
  }),
  route("POST", "/api/v1/organizations/{org_id}/subscription/cancel/", async (c) => {
    const denial = adminOf(c, prm(c, "org_id"));
    if (denial) return denial;
    const o = c.session!.world.orgs.find((x) => x.id === prm(c, "org_id"))!;
    const reason = bodyStr(c, "reason");
    if (reason.length > 500) return fieldErrors({ reason: "Ensure this field has no more than 500 characters." });
    if (c.session!.world.rows[`cancel:${o.id}`]?.length) return err(409, "ALREADY_CANCELLED", "The subscription is already cancelled.");
    c.session!.world.rows[`cancel:${o.id}`] = [{ id: "sub-1", at: nowIso(), reason }];
    audit(c.session!, "subscription.cancelled", o.id, "subscription", "sub-1", {});
    const handlers = adminRoutes.filter((r) => r.method === "GET" && r.pattern.test(`/api/v1/organizations/${o.id}/subscription/`));
    return handlers[0]!.handler(c);
  }),
  route("GET", "/api/v1/organizations/{org_id}/invoices/", (c) => adminOf(c, prm(c, "org_id"), true) ?? page(invoices(c.session!.world, prm(c, "org_id")), c.query)),
  route("GET", "/api/v1/organizations/{org_id}/entitlements/", (c) => {
    const denial = adminOf(c, prm(c, "org_id"), true);
    if (denial) return denial;
    const count = members(c.session!.world, prm(c, "org_id")).length;
    return page(
      [
        { id: "ent-1", resource_type: "projects", limit_value: 15, current_usage: c.session!.world.projects.filter((p) => p.org === prm(c, "org_id")).length, updated_at: nowIso() },
        { id: "ent-2", resource_type: "full_seats", limit_value: 10, current_usage: Math.min(count, 9), updated_at: nowIso() },
        { id: "ent-3", resource_type: "storage_gb", limit_value: 100, current_usage: 82, updated_at: nowIso() },
        { id: "ent-4", resource_type: "sms_messages", limit_value: 500, current_usage: 500, updated_at: nowIso() },
      ],
      c.query,
    );
  }),
  route("POST", "/api/v1/organizations/{org_id}/subscription/quote/", (c) => {
    const denial = adminOf(c, prm(c, "org_id"));
    if (denial) return denial;
    const plan = PLAN_PRICES[bodyStr(c, "plan_code")];
    if (!plan) return fieldErrors({ plan_code: "Offre inconnue." });
    const yearly = bodyStr(c, "billing_cycle") === "YEARLY";
    const amount = yearly ? plan[2] : plan[1];
    return ok({ plan_code: bodyStr(c, "plan_code"), billing_cycle: yearly ? "YEARLY" : "MONTHLY", periods: 1, subtotal: amount, discount: "0.00", total: amount, currency: "XAF" });
  }),
  route("POST", "/api/v1/organizations/{org_id}/subscription/checkout/", (c) => {
    const denial = adminOf(c, prm(c, "org_id"));
    if (denial) return denial;
    if (!PLAN_PRICES[bodyStr(c, "plan_code")]) return fieldErrors({ plan_code: "Offre inconnue." });
    if (bodyStr(c, "method") === "mobile_money" && !/^\+?\d{8,15}$/.test(bodyStr(c, "phone"))) return fieldErrors({ phone: "Numéro invalide." });
    const id = newId("pay");
    audit(c.session!, "subscription.checkout_started", prm(c, "org_id"), "subscription_payment", id, { plan: bodyStr(c, "plan_code") });
    return ok({ checkout_url: `https://checkout.mock.test/pay/${id}`, payment_transaction_id: id, id, subscription: "sub-1", amount: "190000.00", currency: "XAF", provider: "CAMPAY", status: "PENDING", provider_transaction_id: "", failure_reason: "", paid_at: null, created_at: nowIso() }, 201);
  }),
  route("POST", "/api/v1/organizations/{org_id}/subscription/downgrade/", (c) => {
    const denial = adminOf(c, prm(c, "org_id"));
    if (denial) return denial;
    const o = c.session!.world.orgs.find((x) => x.id === prm(c, "org_id"))!;
    const target = bodyStr(c, "plan_code");
    if ((PLAN_RANK[target] ?? 99) >= (PLAN_RANK[o.plan] ?? 0)) return fieldErrors({ plan_code: "Choisissez une offre inférieure." });
    c.session!.world.rows[`downgrade:${o.id}`] = [{ id: "dg", plan_code: target, billing_cycle: bodyStr(c, "billing_cycle") || "MONTHLY" }];
    audit(c.session!, "subscription.downgrade_scheduled", o.id, "subscription", "sub-1", { plan: target });
    return ok({ id: "sub-1", scheduled_plan_code: target });
  }),
  route("DELETE", "/api/v1/organizations/{org_id}/subscription/downgrade/", (c) => {
    const denial = adminOf(c, prm(c, "org_id"));
    if (denial) return denial;
    delete c.session!.world.rows[`downgrade:${prm(c, "org_id")}`];
    return noContent();
  }),

  // ----- audit -----
  route("GET", "/api/v1/audit/", (c) => {
    const s = c.session!;
    const p: Person = me(s);
    const w = s.world;
    w.rows.audit ??= [
      { id: "audit-seed-1", action: "user.login", actor: "u-cp", actor_email: "cp@demo.cm", organization: "11111111-1111-4111-8111-111111111111", organization_name: "BTP Sawa SARL", object_type: "user", object_id: "u-cp", request_id: "req-1", source_ip: "41.202.10.5", metadata: {}, created_at: "2026-12-05T07:55:00Z" },
      { id: "audit-seed-2", action: "project.updated", actor: "u-cp", actor_email: "cp@demo.cm", organization: "11111111-1111-4111-8111-111111111111", organization_name: "BTP Sawa SARL", object_type: "project", object_id: "aaaaaaaa-0000-4000-8000-000000000001", request_id: "req-2", source_ip: "41.202.10.5", metadata: {}, created_at: "2026-12-05T08:10:00Z" },
    ];
    const adminOrgs = p.memberships.filter((m) => m.role === "AO").map((m) => m.org);
    if (!p.platform_role && adminOrgs.length === 0) return denied("PERMISSION_DENIED", "Audit log access is reserved to administrators.");
    const f = (k: string) => c.query.get(k) ?? "";
    const rows = w.rows.audit.filter(
      (r) =>
        (p.platform_role || adminOrgs.includes(String(r.organization))) &&
        (!f("organization") || r.organization === f("organization")) &&
        (!f("action") || String(r.action).includes(f("action"))) &&
        (!f("actor") || String(r.actor_email).includes(f("actor"))) &&
        (!f("object_type") || r.object_type === f("object_type")) &&
        (!f("date_from") || String(r.created_at) >= f("date_from")) &&
        (!f("date_to") || String(r.created_at).slice(0, 10) <= f("date_to")),
    );
    return page(rows, c.query);
  }),
];
