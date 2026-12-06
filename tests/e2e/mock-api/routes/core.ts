/** Phase B endpoints: authentication, account, workspace context, catalog, notifications. */
import { type Ctx, err, fieldErrors, newId, noContent, nowIso, ok, page, type Reply, route, type Route, type Session } from "../kit.ts";
import { CATALOG, featureMap, type Person, type World } from "../world.ts";

export const me = (s: Session): Person => {
  const p = s.world.people.find((x) => x.email === s.email);
  if (!p) throw new Error(`unknown persona ${s.email}`);
  return p;
};

export function userJson(p: Person, w: World) {
  const extra = (w.rows.userPatch?.find((r) => r.id === p.id) ?? {}) as Record<string, unknown>;
  return {
    id: p.id,
    email: p.email,
    first_name: p.first_name,
    last_name: p.last_name,
    email_verified: true,
    preferred_language: "fr",
    timezone: "Africa/Douala",
    mfa_enabled: p.mfa !== "",
    mfa_method: p.mfa || "none",
    platform_role: p.platform_role,
    eula_accepted: true,
    date_joined: "2026-01-15T08:00:00Z",
    ...extra,
  };
}

export function membership(s: Session, orgId: string) {
  const p = me(s);
  const m = p.memberships.find((x) => x.org === orgId);
  const org = s.world.orgs.find((o) => o.id === orgId);
  return m && org ? { m, org } : null;
}

export function context(s: Session, requested: string | null): Reply {
  const p = me(s);
  const w = s.world;
  if (requested && !p.memberships.some((m) => m.org === requested)) return err(403, "NOT_ORG_MEMBER", "You are not a member of this organization.");
  const activeId = requested ?? w.activeOrg[p.id] ?? p.memberships[0]?.org ?? null;
  const active = activeId ? membership(s, activeId) : null;
  const guest = active && ["CLI", "FOU", "STR"].includes(active.m.role);
  return ok({
    user: { id: p.id, email: p.email, first_name: p.first_name, last_name: p.last_name, preferred_language: "fr", timezone: "Africa/Douala", is_platform_admin: !!p.platform_role },
    surface: "WEB",
    memberships: p.memberships.map((m) => ({
      organization_id: m.org,
      organization_name: w.orgs.find((o) => o.id === m.org)?.name ?? m.org,
      role_key: m.role,
      role_code: m.role,
      seat_type: m.seat,
    })),
    active_organization: active ? { id: active.org.id, name: active.org.name, role_code: active.m.role } : null,
    active_project: null,
    projects: active ? w.projects.filter((x) => x.org === active.org.id && (!guest || x.id !== "aaaaaaaa-0000-4000-8000-000000000002")).map((x) => ({ id: x.id, name: x.name, status: x.status })) : [],
    subscription: active
      ? { status: active.org.status, plan_code: active.org.plan, plan_name: active.org.planName, read_only: active.org.readOnly, current_period_end: "2027-01-31T23:59:59Z" }
      : null,
    features: active ? featureMap(active.org, active.m.role) : {},
  });
}

const mine = (s: Session, rows: Record<string, unknown>[]) => rows.filter((r) => r.owner === "*" || r.owner === s.email);
const need = (s: Session | null): Session => {
  if (!s) throw new Error("auth route without session");
  return s;
};

export const coreRoutes: Route[] = [
  // ----- public catalog -----
  route("GET", "/api/health/ready/", () => ok({ status: "ready", checks: { database: true, cache: true } }), false),
  route(
    "GET",
    "/api/v1/plans/",
    (c) =>
      page(
        [
          { code: "PLAN_DECOUVERTE", name: "Découverte", description: "Pour démarrer", price_monthly: "0.00", price_yearly: "0.00", currency: "XAF", trial_days: null, max_projects: 1, max_members: 3, max_storage_gb: 1, full_seats_included: 1, light_seats_included: 2, external_guests_included: 2, offline_grace_days: 7, tier_rank: 0, is_recommended: false, support_tier: "COMMUNITY" },
          { code: "PLAN_ESSENTIEL", name: "Essentiel", description: "Petites entreprises", price_monthly: "25000.00", price_yearly: "250000.00", currency: "XAF", trial_days: 14, max_projects: 5, max_members: 10, max_storage_gb: 20, full_seats_included: 3, light_seats_included: 5, external_guests_included: 10, offline_grace_days: 14, tier_rank: 1, is_recommended: false, support_tier: "EMAIL" },
          { code: "PLAN_PROFESSIONNEL", name: "Professionnel", description: "Entreprises en croissance", price_monthly: "75000.00", price_yearly: "750000.00", currency: "XAF", trial_days: 14, max_projects: 25, max_members: 40, max_storage_gb: 200, full_seats_included: 10, light_seats_included: 20, external_guests_included: 50, offline_grace_days: 30, tier_rank: 2, is_recommended: true, support_tier: "PRIORITY" },
          { code: "PLAN_ENTREPRISE", name: "Entreprise", description: "Grands comptes", price_monthly: "0.00", price_yearly: "0.00", currency: "XAF", trial_days: null, max_projects: -1, max_members: -1, max_storage_gb: -1, full_seats_included: -1, light_seats_included: -1, external_guests_included: -1, offline_grace_days: 60, tier_rank: 4, is_recommended: false, support_tier: "DEDICATED" },
        ],
        c.query,
      ),
    false,
  ),
  route(
    "GET",
    "/api/v1/legal/identity/",
    () =>
      ok({
        product_name: "ConstructEase Pro",
        product_version: "1.0.0",
        licensor_name: "ConstructEase (mock)",
        builder_name: "ETS MONTHE NETWORK",
        supervisor_name: "Mock Supervisor",
        copyright_holder: "ConstructEase (mock)",
        support_email: "support@example.test",
        legal_email: "legal@example.test",
        privacy_email: "privacy@example.test",
        website_url: "https://example.test",
        built_by_credit_fr: "Conçu et développé par ETS MONTHE NETWORK (données de test).",
        built_by_credit_en: "Designed and built by ETS MONTHE NETWORK (test data).",
        current_eula_version: "1.0",
        current_terms_version: "1.0",
        current_privacy_version: "1.0",
      }),
    false,
  ),
  route(
    "GET",
    "/api/v1/legal/eula/current/",
    () => ok({ version: "1.0", title_fr: "Contrat de licence (test)", title_en: "Licence agreement (test)", body_fr: "Texte de test du CLUF.", body_en: "EULA test text.", published_at: "2026-11-01T00:00:00Z", requires_legal_review: true }),
    false,
  ),
  route(
    "GET",
    "/api/v1/releases/latest/",
    (c) =>
      c.query.get("platform") === "linux"
        ? err(404, "NOT_FOUND", "No release published.")
        : ok({
            manifest: { version: "1.4.2", platform: "windows", channel: "stable", url: "https://downloads.example.test/ConstructEase-1.4.2.msix", sha256: "a".repeat(64), size: 104857600, min_supported_version: "1.2.0", changelog: { fr: "Corrections et performances.", en: "Fixes and performance." }, published_at: "2026-11-20T10:00:00Z" },
            signature: "mock",
            key_id: "mock",
            revoked_versions: [],
          }),
    false,
  ),
  route(
    "GET",
    "/api/v1/feature-catalog/",
    () =>
      ok(
        CATALOG.map((f) => ({
          feature_id: f.id,
          module_code: f.module,
          module_name_fr: f.module,
          module_name_en: f.module,
          name_fr: f.fr,
          name_en: f.en,
          benefit_fr: "",
          benefit_en: "",
          min_plan_code: f.plan,
          web_mode: f.web_mode,
          approval_status: "approved",
        })),
      ),
    false,
  ),
  // ----- public auth flows -----
  route(
    "POST",
    "/api/v1/auth/register/",
    (c) => {
      const email = String(c.body.email ?? "");
      if (email === "taken@demo.cm") return fieldErrors({ email: "Un compte existe déjà avec cette adresse." });
      if (String(c.body.password ?? "").length < 12) return fieldErrors({ password: "Ce mot de passe est trop court." });
      return ok({ id: newId("u"), email, first_name: c.body.first_name ?? "", last_name: c.body.last_name ?? "", email_verified: false, preferred_language: "fr", timezone: "Africa/Douala", mfa_enabled: false, mfa_method: "none", platform_role: null, eula_accepted: true, date_joined: nowIso() }, 201);
    },
    false,
  ),
  route("POST", "/api/v1/auth/verify-email/", (c) => (c.body.token === "good-token" ? ok({ id: "u-x", email: "x@demo.cm", first_name: "", last_name: "", email_verified: true, preferred_language: "fr", timezone: "Africa/Douala", mfa_enabled: false, mfa_method: "none", platform_role: null, eula_accepted: true, date_joined: nowIso() }) : err(400, "INVALID_TOKEN", "Lien invalide.", "token")), false),
  route("POST", "/api/v1/auth/resend-verification/", () => ok({ detail: "sent" }), false),
  route("POST", "/api/v1/auth/password-reset/", () => ok({ detail: "sent" }), false),
  route("POST", "/api/v1/auth/password-reset/confirm/", (c) => (c.body.token === "good-token" ? ok({ detail: "ok" }) : err(400, "INVALID_TOKEN", "Lien invalide.", "token")), false),
  // ----- account -----
  route("GET", "/api/v1/auth/me/", (c) => ok(userJson(me(need(c.session)), need(c.session).world))),
  route("PATCH", "/api/v1/auth/me/", (c) => {
    const s = need(c.session);
    const p = me(s);
    if (c.body.first_name === "") return fieldErrors({ first_name: "Ce champ ne peut être vide." });
    if (typeof c.body.first_name === "string") p.first_name = c.body.first_name;
    if (typeof c.body.last_name === "string") p.last_name = c.body.last_name;
    const patch = { id: p.id, ...(c.body.preferred_language ? { preferred_language: c.body.preferred_language } : {}), ...(c.body.timezone ? { timezone: c.body.timezone } : {}) };
    s.world.rows.userPatch = [...(s.world.rows.userPatch ?? []).filter((r) => r.id !== p.id), patch];
    return ok(userJson(p, s.world));
  }),
  route("GET", "/api/v1/auth/sessions/", () =>
    ok([
      { id: "s-1", device_label: "Chrome · Windows", ip_address: "41.202.1.10", created_at: "2026-12-01T08:00:00Z", last_seen_at: nowIso(), is_active: true },
      { id: "s-2", device_label: "ConstructEase Desktop 1.4.2", ip_address: "41.202.1.11", created_at: "2026-11-28T08:00:00Z", last_seen_at: "2026-12-05T17:00:00Z", is_active: true },
    ]),
  ),
  route("DELETE", "/api/v1/auth/sessions/{session_id}/", () => noContent()),
  route("POST", "/api/v1/auth/logout-all/", () => ok({ revoked: 2 })),
  route("GET", "/api/v1/auth/mfa/", (c) => {
    const p = me(need(c.session));
    return ok({ enabled: p.mfa !== "", method: p.mfa || "none", recovery_codes_remaining: p.mfa ? 8 : 0 });
  }),
  route("POST", "/api/v1/auth/mfa/totp/setup/", () => ok({ secret: "JBSWY3DPEHPK3PXP", otpauth_uri: "otpauth://totp/ConstructEase:test?secret=JBSWY3DPEHPK3PXP" })),
  route("POST", "/api/v1/auth/mfa/email/setup/", (c) => ok({ sent_to: me(need(c.session)).email })),
  ...(["totp", "email"] as const).map((kind) =>
    route("POST", `/api/v1/auth/mfa/${kind}/confirm/`, (c: Ctx) => {
      if (c.body.code !== "123456") return err(400, "INVALID_MFA_CODE", "Code invalide.", "code");
      me(need(c.session)).mfa = kind;
      return ok({ recovery_codes: ["AAAA-1111", "BBBB-2222", "CCCC-3333"] });
    }),
  ),
  route("POST", "/api/v1/auth/mfa/disable/", (c) => {
    if (c.body.code !== "123456" && c.body.password !== "Demo-Passw0rd!") return err(400, "INVALID_MFA_CODE", "Code ou mot de passe invalide.");
    me(need(c.session)).mfa = "";
    return noContent();
  }),
  route("GET", "/api/v1/account/activity/", (c) =>
    page(
      Array.from({ length: 27 }, (_, i) => ({ id: `act-${i}`, action: i % 2 ? "LOGIN" : "PROFILE_UPDATED", object_type: i % 2 ? "session" : "user", organization: null, created_at: new Date(Date.now() - i * 3_600_000).toISOString() })),
      c.query,
    ),
  ),
  route("GET", "/api/v1/account/legal-acceptances/", () => ok([{ id: "la-1", version: "1.0", accepted_language: "fr", surface: "WEB", accepted_at: "2026-01-15T08:00:00Z" }])),
  route("GET", "/api/v1/account/invitations/", (c) => ok(c.session!.world.invitations.filter((i) => i.owner === c.session!.email))),
  route("POST", "/api/v1/account/invitations/{id}/accept/", (c) => {
    const s = need(c.session);
    const inv = s.world.invitations.find((i) => i.id === c.params.id && i.owner === s.email);
    if (!inv) return err(404, "NOT_FOUND", "Invitation introuvable.");
    me(s).memberships.push({ org: String(inv.organization), role: String(inv.role_key), seat: "FULL" });
    s.world.invitations = s.world.invitations.filter((i) => i !== inv);
    return ok({ accepted: true });
  }),
  route("POST", "/api/v1/account/invitations/{id}/decline/", (c) => {
    const s = need(c.session);
    s.world.invitations = s.world.invitations.filter((i) => !(i.id === c.params.id && i.owner === s.email));
    return ok({ declined: true });
  }),
  route("POST", "/api/v1/account/data-export/", () => ok({ detail: "queued" }, 202)),
  route("GET", "/api/v1/account/deletion-request/", (c) => {
    const d = c.session!.world.rows.deletion?.[0];
    return d ? ok(d) : err(404, "NOT_FOUND", "No deletion request.");
  }),
  route("POST", "/api/v1/account/deletion-request/", (c) => {
    const d = { id: newId("del"), status: "pending", reason: String(c.body.reason ?? ""), requested_at: nowIso(), resolved_at: null, resolution_note: "" };
    c.session!.world.rows.deletion = [d];
    return ok(d, 201);
  }),
  route("DELETE", "/api/v1/account/deletion-request/", (c) => {
    const d = c.session!.world.rows.deletion?.[0];
    if (!d) return err(404, "NOT_FOUND", "No deletion request.");
    d.status = "cancelled";
    return ok(d);
  }),
  route("GET", "/api/v1/notifications/preferences/", (c) => ok(c.session!.world.prefs)),
  route("PATCH", "/api/v1/notifications/preferences/", (c) => {
    const s = need(c.session);
    if ((c.body.sms_enabled || c.body.whatsapp_enabled) && c.body.phone_e164 && !/^\+\d{8,15}$/.test(String(c.body.phone_e164))) return fieldErrors({ phone_e164: "invalid_phone" });
    Object.assign(s.world.prefs, c.body);
    return ok(s.world.prefs);
  }),
  route("GET", "/api/v1/payments/", (c) =>
    page(
      [{ id: "pay-1", amount: "75000.00", currency: "XAF", status: "COMPLETED", payment_method: "MOBILE_MONEY", provider: "CAMPAY", invoice_reference: "INV-2026-0042", initiated_at: "2026-11-01T09:00:00Z", completed_at: "2026-11-01T09:02:00Z" }],
      c.query,
    ),
  ),
  // ----- workspace -----
  route("GET", "/api/v1/workspace/context/", (c) => context(need(c.session), c.query.get("organization"))),
  route("POST", "/api/v1/workspace/switch/", (c) => {
    const s = need(c.session);
    const org = String(c.body.organization ?? "");
    const m = membership(s, org);
    if (!m) return err(403, "NOT_ORG_MEMBER", "You are not a member of this organization.");
    s.world.activeOrg[me(s).id] = org;
    return ok({ active_organization: { id: m.org.id, name: m.org.name, role_code: m.m.role } });
  }),
  // ----- notifications -----
  route("GET", "/api/v1/notifications/", (c) => page(mine(need(c.session), c.session!.world.notifications), c.query)),
  route("GET", "/api/v1/notifications/unread-count/", (c) => ok({ count: mine(need(c.session), c.session!.world.notifications).filter((n) => !n.is_read).length })),
  route("POST", "/api/v1/notifications/{id}/read/", (c) => {
    const n = c.session!.world.notifications.find((x) => x.id === c.params.id);
    if (!n) return err(404, "NOT_FOUND", "Notification introuvable.");
    n.is_read = true;
    return ok(n);
  }),
  route("POST", "/api/v1/notifications/read-all/", (c) => {
    let count = 0;
    for (const n of mine(need(c.session), c.session!.world.notifications)) if (!n.is_read) {
      n.is_read = true;
      count += 1;
    }
    return ok({ marked_count: count });
  }),
  route("GET", "/api/v1/notifications/web-push/", () => ok({ enabled: false, public_key: null, subscribed: false })),
];
