import { describe, expect, it } from "vitest";
import { buildContainer } from "@/di/container";
import { createApiClient } from "@/infrastructure/api/client";
import { HttpPlatformRepository } from "@/infrastructure/repositories/platform-repository";
import { mockFetch } from "../mock-fetch";

const SAWA = "11111111-1111-4111-8111-111111111111";
const WOURI = "22222222-2222-4222-8222-222222222222";

function container(email: string) {
  const f = mockFetch(email);
  return { c: buildContainer(createApiClient({ baseUrl: "http://api", fetch: f.impl })), f };
}

describe("organization admin use cases (AO)", () => {
  it("reads and updates the organization profile", async () => {
    const { c, f } = container("ao@demo.cm");
    const p = await c.orgAdmin.profile(SAWA);
    expect(p).toMatchObject({ name: "BTP Sawa SARL", country: "CM", currency: "XAF", isActive: true });
    await expect(c.orgAdmin.updateProfile(SAWA, { name: "  " })).rejects.toMatchObject({ kind: "validation" });
    const updated = await c.orgAdmin.updateProfile(SAWA, { name: "BTP Sawa", phone: "+237699000000" });
    expect(updated).toMatchObject({ name: "BTP Sawa", phone: "+237699000000" });
    expect(f.world.orgs[0]?.name).toBe("BTP Sawa");
    await expect(c.orgAdmin.updateProfile(SAWA, { email: "bad" })).rejects.toMatchObject({ kind: "validation" });
  });

  it("lists members, changes a role with If-Match and reports conflicts", async () => {
    const { c, f } = container("ao@demo.cm");
    const page = await c.orgAdmin.members(SAWA, 1);
    expect(page.count).toBeGreaterThan(5);
    const ing = page.items.find((m) => m.email === "ing@demo.cm")!;
    expect(ing).toMatchObject({ roleKey: "ING", seatType: "full", version: 1, isBillingOwner: false });
    expect((await c.orgAdmin.members(SAWA, 1, "ngono")).items).toHaveLength(1);

    const changed = await c.orgAdmin.changeRole(SAWA, ing, "CP");
    expect(changed).toMatchObject({ roleKey: "CP", version: 2 });
    expect(f.calls.at(-1)?.body).toEqual({ role: "CP" });
    expect(f.calls.at(-1)?.headers.get("if-match")).toBe('"1"');
    // A stale copy (version 1) is refused: the conflict is surfaced, never overwritten.
    await expect(c.orgAdmin.changeRole(SAWA, ing, "FIN")).rejects.toMatchObject({ kind: "conflict", currentVersion: 2 });

    const tec = page.items.find((m) => m.email === "tec@demo.cm")!;
    await c.orgAdmin.removeMember(SAWA, tec.id);
    expect((await c.orgAdmin.members(SAWA, 1)).items.some((m) => m.email === "tec@demo.cm")).toBe(false);
    const owner = page.items.find((m) => m.isBillingOwner)!;
    await expect(c.orgAdmin.removeMember(SAWA, owner.id)).rejects.toMatchObject({ code: "BILLING_OWNER" });
  });

  it("invites, lists and revokes invitations", async () => {
    const { c } = container("ao@demo.cm");
    await expect(c.orgAdmin.invite(SAWA, "nope", "")).rejects.toMatchObject({ kind: "validation" });
    await c.orgAdmin.invite(SAWA, "  New.Person@Example.cm ", "ING");
    const inv = await c.orgAdmin.invitations(SAWA, 1);
    expect(inv.items[0]).toMatchObject({ email: "new.person@example.cm", roleKey: "ING", status: "pending" });
    await expect(c.orgAdmin.invite(SAWA, "ing@demo.cm", "ING")).rejects.toMatchObject({ kind: "validation" });
    await c.orgAdmin.revokeInvitation(SAWA, inv.items[0]!.id);
    expect((await c.orgAdmin.invitations(SAWA, 1)).items[0]?.status).toBe("revoked");
  });

  it("custom roles need the Business plan (plan denial, not a crash)", async () => {
    const { c, f } = container("ao@demo.cm");
    const roles = await c.orgAdmin.roles(SAWA);
    expect(roles.find((r) => r.key === "AO")).toMatchObject({ isPortalOnly: true, isDesktopAllowed: false });
    await expect(c.orgAdmin.createRole(SAWA, "Bad", "", "full")).rejects.toMatchObject({ kind: "validation" });
    await expect(c.orgAdmin.createRole(SAWA, "site_lead", "Chef de site", "full")).rejects.toMatchObject({ kind: "denied", denial: "plan" });
    f.world.orgs[0]!.plan = "PLAN_ENTREPRISE";
    const created = await c.orgAdmin.createRole(SAWA, "site_lead", "  Chef de site ", "light");
    expect(created).toMatchObject({ key: "site_lead", name: "Chef de site", isSystem: false, defaultSeatType: "light" });
    await c.orgAdmin.deleteRole(SAWA, created.id);
    await expect(c.orgAdmin.deleteRole(SAWA, "role-CP")).rejects.toMatchObject({ code: "SYSTEM_ROLE" });
  });

  it("reads and updates the security policy", async () => {
    const { c } = container("ao@demo.cm");
    expect(await c.orgAdmin.securityPolicy(SAWA)).toMatchObject({ enforceTwoFactor: false, sessionTtlHours: 12, minPasswordLength: 10 });
    await expect(c.orgAdmin.updateSecurityPolicy(SAWA, { enforceTwoFactor: true, sessionTtlHours: 0, minPasswordLength: 10, requireComplexPassword: true })).rejects.toMatchObject({ kind: "validation" });
    const p = await c.orgAdmin.updateSecurityPolicy(SAWA, { enforceTwoFactor: true, sessionTtlHours: 8, minPasswordLength: 12, requireComplexPassword: true });
    expect(p).toMatchObject({ enforceTwoFactor: true, sessionTtlHours: 8, minPasswordLength: 12 });
    expect(p.updatedAt).not.toBeNull();
  });

  it("filters the audit log and drops empty filters", async () => {
    const { c, f } = container("ao@demo.cm");
    const all = await c.orgAdmin.audit({ organization: SAWA }, 1);
    expect(all.items[0]).toMatchObject({ organizationName: "BTP Sawa SARL" });
    await c.orgAdmin.audit({ organization: SAWA, action: "login", actor: " ", objectType: "" }, 1);
    const url = f.calls.at(-1)!.path;
    expect(url).toBe("/api/v1/audit/");
    const logins = await c.orgAdmin.audit({ action: "login" }, 1);
    expect(logins.items.every((e) => e.action.includes("login"))).toBe(true);
  });

  it("non-AO members are denied by the API", async () => {
    const { c } = container("cp@demo.cm");
    await expect(c.orgAdmin.securityPolicy(SAWA)).rejects.toMatchObject({ kind: "denied", denial: "permission" });
    await expect(c.orgAdmin.invitations(WOURI, 1)).rejects.toMatchObject({ kind: "denied" });
  });

  it("schedules and cancels a downgrade", async () => {
    const { c } = container("ao@demo.cm");
    await c.billing.scheduleDowngrade(SAWA, "PLAN_ESSENTIEL", "MONTHLY");
    expect(await c.billing.subscription(SAWA)).toMatchObject({ scheduledPlanCode: "PLAN_ESSENTIEL" });
    await c.billing.cancelDowngrade(SAWA);
    expect(await c.billing.subscription(SAWA)).toMatchObject({ scheduledPlanCode: null });
  });
});

describe("platform use cases (Super Admin)", () => {
  it("platform owner covers organizations, transactions and refunds (four eyes)", async () => {
    const { c } = container("sa@demo.cm");
    expect((await c.platform.organizations(1)).count).toBe(3);
    expect((await c.platform.organizations(1, " wouri ")).items.map((o) => o.name)).toEqual(["Immobilière du Wouri"]);
    const tx = await c.platform.transactions(1, "CE-2026-0007");
    expect(tx.items[0]).toMatchObject({ status: "FAILED", failureReason: "Solde insuffisant", organizationName: "Immobilière du Wouri" });
    expect(tx.items[0]?.amount).toEqual({ amount: "25000.00", currency: "XAF" });
    const refunds = await c.platform.refunds(1);
    expect(refunds.items.map((r) => r.status)).toEqual(["pending_second_approval", "manual_required"]);
    expect(await c.platform.secondApproveRefund("rf-1")).toMatchObject({ status: "processing" });
    await expect(c.platform.secondApproveRefund("rf-1")).rejects.toMatchObject({ code: "INVALID_STATE" });
    await expect(c.platform.completeRefund("rf-2", " ")).rejects.toMatchObject({ kind: "validation" });
    expect(await c.platform.completeRefund("rf-2", " RF-PROV-1 ")).toMatchObject({ status: "succeeded" });
  });

  it("proformas, coupons and payment kill switches", async () => {
    const { c } = container("sa@demo.cm");
    const pf = await c.platform.proformas(1, "PROOF_SUBMITTED");
    expect(pf.items[0]).toMatchObject({ number: "PF-2026-0031", status: "PROOF_SUBMITTED" });
    await expect(c.platform.validateProforma("pf-1", "abc")).rejects.toMatchObject({ kind: "validation" });
    expect(await c.platform.validateProforma("pf-1", "890000")).toMatchObject({ status: "AWAITING_SECOND_APPROVAL", amountReceived: "890000" });
    await expect(c.platform.rejectProforma("pf-1", "court")).rejects.toMatchObject({ kind: "validation" });
    expect(await c.platform.rejectProforma("pf-1", "Preuve de virement illisible")).toMatchObject({ status: "REJECTED" });

    expect((await c.platform.coupons(1)).items[0]).toMatchObject({ code: "BATIR2026", percentOff: "20.00", redeemedCount: 12 });
    await expect(c.platform.createCoupon({ code: "x", kind: "PROMO", description: "" })).rejects.toMatchObject({ kind: "validation" });
    const coupon = await c.platform.createCoupon({ code: " noel26 ", kind: "PROMO", description: "Noël", percentOff: "15" });
    expect(coupon).toMatchObject({ code: "NOEL26", isActive: true });
    await expect(c.platform.createCoupon({ code: "NOEL26", kind: "PROMO", description: "", percentOff: "10" })).rejects.toMatchObject({ kind: "validation" });
    expect(await c.platform.setCouponActive(coupon.id, false)).toMatchObject({ isActive: false });

    expect((await c.platform.killSwitches(1)).items[0]).toMatchObject({ provider: "DIGITALIST_PAY", isActive: true });
    await expect(c.platform.createKillSwitch({ reason: "x" })).rejects.toMatchObject({ kind: "validation" });
    const ks = await c.platform.createKillSwitch({ provider: "CAMPAY", reason: "Maintenance prestataire planifiée" });
    expect(await c.platform.setKillSwitchActive(ks.id, false)).toMatchObject({ isActive: false });
  });

  it("releases, feature availability (shared data), overrides and devices", async () => {
    const { c, f } = container("sa@demo.cm");
    const rel = await c.platform.releases(1);
    expect(rel.items.map((r) => r.platform)).toEqual(["windows", "linux"]);
    const input = { version: " 1.5.0 ", platform: "linux" as const, channel: "stable" as const, downloadUrl: "https://dl.example.cm/x.AppImage", sha256: "A".repeat(64), sizeBytes: 5, minSupportedVersion: "", changelogFr: "", changelogEn: "" };
    await expect(c.platform.createRelease({ ...input, sha256: "nope" })).rejects.toMatchObject({ kind: "validation" });
    const created = await c.platform.createRelease(input);
    expect(created).toMatchObject({ version: "1.5.0", sha256: "a".repeat(64), signed: true, publishedAt: null });
    expect((await c.platform.publishRelease(created.id)).publishedAt).not.toBeNull();
    expect((await c.platform.revokeRelease(created.id)).revokedAt).not.toBeNull();

    await expect(c.platform.setFeatureAvailability("M3-01", { temporarilyUnavailable: true, noteFr: " ", noteEn: "" })).rejects.toMatchObject({ kind: "validation" });
    await c.platform.setFeatureAvailability("M3-01", { temporarilyUnavailable: true, noteFr: "Maintenance", noteEn: "Maintenance" });
    expect(f.world.orgs.every((o) => o.killed.includes("M3-01"))).toBe(true);
    await c.platform.setFeatureAvailability("M3-01", { temporarilyUnavailable: false, noteFr: "", noteEn: "" });
    expect(f.world.orgs.some((o) => o.killed.includes("M3-01"))).toBe(false);

    await expect(c.platform.createOverride({ organizationId: "", reason: "" })).rejects.toMatchObject({ kind: "validation" });
    const ov = await c.platform.createOverride({ organizationId: SAWA, featureId: "M1-10", grantAccess: true, reason: "Pilote commercial validé par la direction" });
    expect(ov).toMatchObject({ organizationId: SAWA, featureId: "M1-10", grantAccess: true });
    expect((await c.platform.overrides(1)).count).toBe(1);
    await c.platform.deleteOverride(ov.id);
    expect((await c.platform.overrides(1)).count).toBe(0);

    await expect(c.platform.revokeDevice("not-a-uuid", "Poste volé sur chantier")).rejects.toMatchObject({ kind: "validation" });
    await expect(c.platform.revokeDevice("d0000000-0000-4000-8000-000000000001", "court")).rejects.toMatchObject({ kind: "validation" });
    // Shared world: the AO's device list and the platform revocation see the same record.
    const ao = buildContainer(createApiClient({ baseUrl: "http://api", fetch: mockFetch("ao@demo.cm", f.world).impl }));
    expect((await ao.billing.devices(SAWA)).filter((d) => d.isActive)).toHaveLength(2);
    await c.platform.revokeDevice(" d0000000-0000-4000-8000-000000000001 ", " Poste volé sur chantier ");
    expect((await ao.billing.devices(SAWA)).filter((d) => d.isActive)).toHaveLength(1);
  });

  it("deletion requests, backups and health", async () => {
    const { c } = container("sa@demo.cm");
    const del = await c.platform.deletionRequests(1);
    expect(del.items[0]).toMatchObject({ userId: "u-old", status: "pending" });
    await expect(c.platform.resolveDeletion("del-1", "rejected", "non")).rejects.toMatchObject({ kind: "validation" });
    expect(await c.platform.resolveDeletion("del-1", "completed", "")).toMatchObject({ status: "completed" });
    const b = await c.platform.backups(1);
    expect(b.items[0]).toMatchObject({ status: "success", isEncrypted: true });
    expect(await c.platform.backupStatus()).toMatchObject({ retention_days: 30 });
    expect(await c.platform.startBackup()).toMatchObject({ kind: "manual", status: "pending" });
    expect(await c.platform.health()).toMatchObject({ ready: true });
    expect(await c.platform.paymentsHealth()).toMatchObject({ webhooks_backlog: 2 });
  });

  it("sub-roles are refused outside their capabilities", async () => {
    const { c } = container("rm@demo.cm");
    expect((await c.platform.releases(1)).count).toBe(2);
    await expect(c.platform.refunds(1)).rejects.toMatchObject({ kind: "denied", denial: "permission" });
    const fm = container("fm@demo.cm").c;
    await expect(fm.platform.releases(1)).rejects.toMatchObject({ kind: "denied" });
    expect((await fm.platform.coupons(1)).count).toBe(1);
    const sup = container("sup@demo.cm").c;
    await expect(sup.platform.revokeDevice("d0000000-0000-4000-8000-000000000009", "Appareil perdu par le technicien")).rejects.toMatchObject({ kind: "not_found" });
  });

  it("health reports not ready when the probe fails", async () => {
    const failing = createApiClient({ baseUrl: "http://api", fetch: (async () => new Response("down", { status: 503 })) as typeof fetch });
    const h = await new HttpPlatformRepository(failing).health();
    expect(h.ready).toBe(false);
    expect(Object.keys(h.checks)).toEqual(["error"]);
  });
});
