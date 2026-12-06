import { describe, expect, it } from "vitest";
import { buildContainer } from "@/di/container";
import { createApiClient } from "@/infrastructure/api/client";
import { toPage } from "@/infrastructure/repositories/mappers";
import { HttpBillingRepository } from "@/infrastructure/repositories/billing-repository";
import { toWorkspaceContext } from "@/infrastructure/repositories/workspace-repository";
import { fakeFetch } from "../fixtures";
import { mockFetch } from "../mock-fetch";

const ORG = "11111111-1111-4111-8111-111111111111";

function container(email = "cp@demo.cm") {
  const f = mockFetch(email);
  return { c: buildContainer(createApiClient({ baseUrl: "http://api", fetch: f.impl })), f };
}

describe("catalog repository", () => {
  it("maps plans, legal identity, EULA, releases, health and the feature catalog", async () => {
    const { c } = container();
    const plans = await c.catalog.plans();
    expect(plans.map((p) => p.code)).toEqual(["PLAN_DECOUVERTE", "PLAN_ESSENTIEL", "PLAN_PROFESSIONNEL", "PLAN_ENTREPRISE"]);
    expect(plans[2]).toMatchObject({ priceMonthly: "75000.00", isRecommended: true, fullSeats: 10 });
    expect(await c.catalog.legalIdentity()).toMatchObject({ builderName: "ETS MONTHE NETWORK", currentEulaVersion: "1.0" });
    expect(await c.catalog.currentEula()).toMatchObject({ version: "1.0", requiresLegalReview: true });
    const [win, linux] = await c.catalog.latestReleases();
    expect(win).toMatchObject({ version: "1.4.2", sizeBytes: 104857600, notesFr: "Corrections et performances." });
    expect(linux?.version).toBeNull();
    expect(await c.catalog.health()).toEqual({ status: "ready", checks: { database: true, cache: true } });
    const features = await c.catalog.features();
    expect(features).toHaveLength(197);
    expect(features.find((f) => f.featureId === "M10-01")?.module).toBe("M10");
  });
});

describe("workspace repository", () => {
  it("maps the context and switches organization", async () => {
    const { c, f } = container();
    const ctx = await c.workspace.load({ organizationId: ORG });
    expect(ctx.activeOrganization).toEqual({ id: ORG, name: "BTP Sawa SARL", roleCode: "CP" });
    expect(ctx.memberships).toHaveLength(2);
    expect(ctx.features["M3-01"]).toMatchObject({ allowed: true, module: "M3" });
    expect(ctx.subscription).toMatchObject({ planCode: "PLAN_PROFESSIONNEL", readOnly: false });
    await c.workspace.switchOrganization(ctx, "22222222-2222-4222-8222-222222222222");
    expect(f.calls.at(-1)?.body).toEqual({ organization: "22222222-2222-4222-8222-222222222222" });
    await expect(c.workspace.load({ organizationId: "33333333-3333-4333-8333-333333333333" })).rejects.toMatchObject({ code: "NOT_ORG_MEMBER" });
  });

  it("reads an incomplete context defensively", () => {
    const ctx = toWorkspaceContext({ features: { X: { web_mode: "weird", surfaces: ["A"] } } });
    expect(ctx.features.X).toMatchObject({ webMode: "full", allowed: false, writeReasonCode: "" });
    expect(ctx.activeOrganization).toBeNull();
    expect(ctx.subscription).toBeNull();
    expect(ctx.surface).toBe("WEB");
  });
});

describe("account and registration", () => {
  it("covers profile, sessions, MFA, invitations, privacy and preferences", async () => {
    const { c } = container("new@demo.cm");
    expect(await c.account.me()).toMatchObject({ email: "new@demo.cm", mfaEnabled: false });
    expect(await c.account.updateProfile({ firstName: "Nadia", lastName: "E", preferredLanguage: "en" })).toMatchObject({ firstName: "Nadia", preferredLanguage: "en" });
    expect(await c.account.sessions()).toHaveLength(2);
    await c.account.revokeSession("s-1");
    await c.account.logoutAll();
    expect(await c.account.mfaStatus()).toEqual({ enabled: false, method: "none", recoveryCodesRemaining: 0 });
    expect((await c.account.startTotp()).secret).toBe("JBSWY3DPEHPK3PXP");
    expect(await c.account.confirmTotp("123456")).toHaveLength(3);
    expect((await c.account.startEmailMfa()).sentTo).toBe("new@demo.cm");
    expect(await c.account.confirmEmailMfa("123456")).toHaveLength(3);
    await c.account.disableMfa({ code: "123456" });
    const activity = await c.account.activity(2);
    expect(activity).toMatchObject({ count: 27, hasPrevious: true, hasNext: false });
    expect(await c.account.legalAcceptances()).toEqual([{ id: "la-1", version: "1.0", language: "fr", surface: "WEB", acceptedAt: "2026-01-15T08:00:00Z" }]);
    const inv = await c.account.invitations();
    expect(inv[0]).toMatchObject({ organizationName: "Immobilière du Wouri", roleKey: "ING" });
    await c.account.acceptInvitation(inv[0]!.id);
    expect(await c.account.invitations()).toEqual([]);
    await c.account.declineInvitation("none");
    await c.account.requestDataExport();
    expect(await c.account.deletionRequest()).toBeNull();
    expect(await c.account.requestDeletion("why")).toMatchObject({ status: "pending", reason: "why" });
    expect(await c.account.cancelDeletion()).toMatchObject({ status: "cancelled" });
    expect(await c.account.notificationPreferences()).toMatchObject({ emailDigestFrequency: "daily", smsEnabled: false });
    expect(await c.account.updateNotificationPreferences({ smsEnabled: true, phoneE164: "+237699000000" })).toMatchObject({ smsEnabled: true, phoneE164: "+237699000000" });
  });

  it("registration gateway maps users and field errors", async () => {
    const { c } = container();
    const base = { password: "Long-enough-pass1", passwordConfirm: "Long-enough-pass1", acceptTerms: true, firstName: "A", lastName: "B", preferredLanguage: "fr" as const, timezone: "Africa/Douala" };
    expect(await c.auth.register({ ...base, email: "x@demo.cm" })).toMatchObject({ email: "x@demo.cm", emailVerified: false });
    await expect(c.auth.register({ ...base, email: "taken@demo.cm" })).rejects.toMatchObject({ kind: "validation" });
    expect(await c.auth.verifyEmail("good-token")).toMatchObject({ emailVerified: true });
    await c.auth.resendVerification("x@demo.cm");
    await c.auth.requestPasswordReset("x@demo.cm");
    await c.auth.confirmPasswordReset("good-token", "a", "a");
    await expect(c.auth.confirmPasswordReset("bad", "a", "a")).rejects.toMatchObject({ code: "INVALID_TOKEN" });
  });
});

describe("notifications and billing", () => {
  it("lists, counts and marks notifications; Web Push key only when enabled", async () => {
    const { c } = container();
    const page = await c.notifications.list(1);
    expect(page.items[0]).toMatchObject({ id: "n-1", priority: "HIGH", isRead: false });
    expect((await c.notifications.list(1, true)).items.every((n) => !n.isRead)).toBe(true);
    expect(await c.notifications.unreadCount()).toBe(2);
    await c.notifications.markRead("n-1");
    expect(await c.notifications.markAllRead()).toBe(1);
    expect(await c.notifications.webPushPublicKey()).toBeNull();
    const on = fakeFetch({
      "GET /api/v1/notifications/web-push/": [200, { data: { enabled: true, public_key: "BKey", subscribed: false } }],
      "POST /api/v1/notifications/web-push/subscriptions/": [201, { data: { id: "s", is_active: true } }],
      "DELETE /api/v1/notifications/web-push/subscriptions/": [200, { data: { removed: 1 } }],
    });
    const c2 = buildContainer(createApiClient({ baseUrl: "http://api", fetch: on.impl }));
    expect(await c2.notifications.webPushPublicKey()).toBe("BKey");
    await c2.notifications.subscribePush({ endpoint: "https://push", keys: { p256dh: "p", auth: "a" } });
    await c2.notifications.unsubscribePush("https://push");
    expect(on.calls.map((r) => r.method)).toEqual(["GET", "POST", "DELETE"]);
  });

  it("maps payments, subscription, invoices, usage, devices, quote, checkout and verification", async () => {
    const sub = { id: "s", plan: { code: "PLAN_ESSENTIEL", name: "Essentiel" }, status: "ACTIVE", billing_cycle: "YEARLY", current_period_start: "2026-01-01", current_period_end: "2027-01-01" };
    const device = { id: "d", user_email: "a@b.c", label: "PC", platform: "windows", app_version: "1.4.2", last_seen_at: null, is_active: true, revoked_at: null };
    const pay = { id: "p", amount: "1000.00", currency: "XAF", status: "PENDING", payment_method: "MOBILE_MONEY", provider: "CAMPAY", invoice_reference: "INV", initiated_at: "d", completed_at: null };
    const f = fakeFetch({
      "GET /api/v1/organizations/o/subscription/": [200, { data: sub }],
      "GET /api/v1/organizations/o/invoices/": [200, { data: [{ id: "i", invoice_number: "F-1", plan_name: "Essentiel", amount: "250000.00", currency: "XAF", status: "PAID", due_date: "d", paid_at: "d", period_start: "a", period_end: "b" }], pagination: { count: 1 } }],
      "GET /api/v1/organizations/o/entitlements/": [200, { data: [{ id: "e", resource_type: "projects", limit_value: 5, current_usage: 4 }], pagination: { count: 1 } }],
      "GET /api/v1/organizations/o/licensing/devices/": [200, { data: [device] }],
      "POST /api/v1/organizations/o/licensing/devices/d/revoke/": [200, { data: { ...device, is_active: false, revoked_at: "now" } }],
      "GET /api/v1/payments/": [200, { data: [pay], pagination: { count: 1 } }],
      "POST /api/v1/organizations/o/subscription/quote/": [200, { data: { total: "250000.00" } }],
      "POST /api/v1/organizations/o/subscription/checkout/": [200, { data: { checkout_url: "https://pay.example/x", payment_transaction_id: "t" } }],
      "POST /api/v1/payments/p/verify/": [200, { data: { ...pay, status: "COMPLETED" } }],
      "GET /api/v1/organizations/none/subscription/": [404, { errors: [] }],
      "GET /api/v1/organizations/err/subscription/": [500, { errors: [] }],
    });
    const repo = new HttpBillingRepository(createApiClient({ baseUrl: "http://api", fetch: f.impl }));
    expect(await repo.subscription("o")).toMatchObject({ planCode: "PLAN_ESSENTIEL", billingCycle: "YEARLY", trialEndsAt: null });
    expect(await repo.subscription("none")).toBeNull();
    await expect(repo.subscription("err")).rejects.toMatchObject({ kind: "server" });
    expect((await repo.invoices("o", { page: 1 })).items[0]).toMatchObject({ number: "F-1", total: { amount: "250000.00", currency: "XAF" } });
    expect(await repo.usage("o")).toEqual([{ id: "e", resource: "projects", limit: 5, used: 4 }]);
    expect((await repo.devices("o"))[0]).toMatchObject({ platform: "windows", isActive: true });
    expect(await repo.revokeDevice("o", "d", "lost")).toMatchObject({ isActive: false, revokedAt: "now" });
    expect((await repo.payments({ page: 1 })).items[0]).toMatchObject({ method: "MOBILE_MONEY", reference: "INV" });
    expect(await repo.quote("o", "PLAN_ESSENTIEL", "YEARLY")).toEqual({ total: "250000.00" });
    expect(await repo.checkout("o", { planCode: "P", billingCycle: "MONTHLY", method: "card", countryCode: "CM", returnUrl: "https://x" })).toEqual({ checkoutUrl: "https://pay.example/x", transactionId: "t" });
    expect((await repo.verifyPayment("p")).status).toBe("COMPLETED");
  });

  it("toPage accepts plain arrays and undefined", () => {
    expect(toPage([1, 2], (x: number) => x * 2)).toMatchObject({ items: [2, 4], count: 2, hasNext: false });
    expect(toPage(undefined, (x: number) => x).items).toEqual([]);
  });
});
