import { describe, expect, it, vi } from "vitest";
import { billingUseCases } from "@/application/billing/use-cases";
import { catalogUseCases } from "@/application/catalog/use-cases";
import { accountUseCases, authUseCases, validateRegistration } from "@/application/identity/use-cases";
import { notificationUseCases } from "@/application/notifications/use-cases";
import { isWebSurfaceToken, needsRefresh, readClaims, type AuthTokenGateway } from "@/application/session/tokens";
import { sessionUseCases } from "@/application/session/use-cases";
import { workspaceUseCases } from "@/application/workspace/use-cases";
import { type BillingRepository } from "@/domain/billing/ports";
import { type CatalogRepository } from "@/domain/catalog/ports";
import { type AccountRepository, type RegistrationGateway, type SessionGateway } from "@/domain/identity/ports";
import { type NotificationRepository } from "@/domain/notifications/ports";
import { DomainError } from "@/domain/shared/errors";
import { type WorkspaceRepository } from "@/domain/workspace/ports";
import { makeContext, token } from "../fixtures";

const NOW = 1_800_000_000;
const user = { id: "u", email: "a@b.c", firstName: "", lastName: "", emailVerified: true, preferredLanguage: "fr" as const, timezone: "Africa/Douala", mfaEnabled: false, mfaMethod: "none", platformRole: null, eulaAccepted: true, dateJoined: "" };

describe("session tokens", () => {
  it("reads claims and decides refresh", () => {
    const t = token({ exp: NOW + 300, srf: "WEB", user_id: "u1" });
    expect(readClaims(t)).toEqual({ exp: NOW + 300, surface: "WEB", userId: "u1" });
    expect(readClaims("garbage")).toEqual({ exp: null, surface: null, userId: null });
    expect(readClaims("a.!!!.c")).toEqual({ exp: null, surface: null, userId: null });
    expect(needsRefresh(t, NOW)).toBe(false);
    expect(needsRefresh(t, NOW + 250)).toBe(true);
    expect(needsRefresh(undefined, NOW)).toBe(true);
    expect(isWebSurfaceToken(token({ srf: "DESKTOP" }))).toBe(false);
    expect(isWebSurfaceToken(token({}))).toBe(true);
  });
});

function gateway(over: Partial<AuthTokenGateway> = {}): AuthTokenGateway {
  return {
    login: vi.fn(async () => ({ kind: "tokens" as const, tokens: { access: token({ srf: "WEB", exp: NOW + 900 }), refresh: "r" }, user })),
    verifyMfa: vi.fn(async () => ({ kind: "tokens" as const, tokens: { access: token({ srf: "WEB", exp: NOW + 900 }), refresh: "r" }, user })),
    resendMfa: vi.fn(async () => undefined),
    refresh: vi.fn(async () => ({ access: token({ srf: "WEB", exp: NOW + 900 }), refresh: "r2" })),
    logout: vi.fn(async () => undefined),
    ...over,
  };
}

describe("session use cases (BFF)", () => {
  it("normalizes the e-mail and refuses empty input", async () => {
    const g = gateway();
    const s = sessionUseCases(g);
    await s.signIn("  CP@Demo.cm ", "pw");
    expect(g.login).toHaveBeenCalledWith("cp@demo.cm", "pw");
    await expect(s.signIn("", "pw")).rejects.toMatchObject({ code: "REQUIRED" });
    await expect(s.completeMfa("ch", " ")).rejects.toMatchObject({ code: "REQUIRED" });
    await s.completeMfa("ch", "12 34 56");
    expect(g.verifyMfa).toHaveBeenCalledWith("ch", "123456");
    await s.resendMfa("ch");
    expect(g.resendMfa).toHaveBeenCalledWith("ch");
  });

  it("refuses a desktop token on the web", async () => {
    const s = sessionUseCases(gateway({ login: async () => ({ kind: "tokens", tokens: { access: token({ srf: "DESKTOP" }), refresh: "r" }, user }) }));
    await expect(s.signIn("a@b.c", "pw")).rejects.toMatchObject({ code: "WRONG_SURFACE" });
  });

  it("passes the MFA step through", async () => {
    const s = sessionUseCases(gateway({ login: async () => ({ kind: "mfa_required", challenge: "c", method: "email" }) }));
    await expect(s.signIn("a@b.c", "pw")).resolves.toEqual({ kind: "mfa_required", challenge: "c", method: "email" });
  });

  it("refreshes only near expiry and signs out on refresh failure", async () => {
    const g = gateway();
    const s = sessionUseCases(g);
    const fresh = token({ srf: "WEB", exp: NOW + 600 });
    expect(await s.ensureFresh({ access: fresh, refresh: "r" }, NOW)).toEqual({ tokens: { access: fresh, refresh: "r" }, rotated: false });
    expect(await s.ensureFresh({ access: token({ exp: NOW + 10 }), refresh: "r" }, NOW)).toMatchObject({ rotated: true, tokens: { refresh: "r2" } });
    expect(await s.ensureFresh({ access: fresh }, NOW)).toBeNull();
    const failing = sessionUseCases(gateway({ refresh: async () => { throw new Error("401"); } }));
    expect(await failing.ensureFresh({ refresh: "r" }, NOW)).toBeNull();
    const desktop = sessionUseCases(gateway({ refresh: async () => ({ access: token({ srf: "DESKTOP" }), refresh: "x" }) }));
    expect(await desktop.ensureFresh({ refresh: "r" }, NOW)).toBeNull();
  });

  it("sign-out is best effort", async () => {
    const g = gateway({ logout: vi.fn(async () => { throw new Error("down"); }) });
    await expect(sessionUseCases(g).signOut({ access: "a", refresh: "r" })).resolves.toBeUndefined();
    await sessionUseCases(g).signOut({});
    expect(g.logout).toHaveBeenCalledTimes(1);
  });
});

describe("identity use cases", () => {
  const reg: RegistrationGateway = {
    register: vi.fn(async () => user),
    verifyEmail: vi.fn(async () => user),
    resendVerification: vi.fn(async () => undefined),
    requestPasswordReset: vi.fn(async () => undefined),
    confirmPasswordReset: vi.fn(async () => undefined),
  };
  const session: SessionGateway = { login: vi.fn(), verifyMfa: vi.fn(), resendMfa: vi.fn(), logout: vi.fn() };
  const data = { email: " A@B.cm ", password: "x", passwordConfirm: "x", acceptTerms: true, firstName: "A", lastName: "B", preferredLanguage: "fr" as const, timezone: "Africa/Douala" };

  it("validates registration before calling the API", async () => {
    expect(() => validateRegistration({ ...data, email: "bad", passwordConfirm: "y", acceptTerms: false, password: "" })).toThrow(DomainError);
    try {
      validateRegistration({ ...data, email: "bad", passwordConfirm: "y", acceptTerms: false });
    } catch (e) {
      expect((e as DomainError).fieldMessages()).toEqual({ email: "invalid_email", passwordConfirm: "password_mismatch", acceptTerms: "accept_terms" });
    }
    const auth = authUseCases(session, reg);
    await auth.register(data);
    expect(reg.register).toHaveBeenCalledWith(expect.objectContaining({ email: "a@b.cm" }));
    expect(reg.register).toHaveBeenCalledWith(expect.not.objectContaining({ passwordConfirm: "x" }));
    await expect(auth.confirmPasswordReset("t", "a", "b")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await auth.confirmPasswordReset("t", "a", "a");
    await auth.requestPasswordReset(" X@Y.cm ");
    expect(reg.requestPasswordReset).toHaveBeenCalledWith("x@y.cm");
    await auth.resendVerification("X@Y.cm");
    await auth.verifyEmail("t");
    auth.login("a", "b");
    auth.verifyMfa("c", "d");
    auth.resendMfa("c");
    auth.logout();
    expect(session.logout).toHaveBeenCalled();
  });

  it("account use cases clean input and validate phone numbers", async () => {
    const repo = new Proxy({} as AccountRepository, { get: (_t, p) => (p === "then" ? undefined : vi.fn(async (...a: unknown[]) => [p, ...a])) });
    const acc = accountUseCases(repo);
    expect(await acc.updateProfile({ firstName: " A ", lastName: " B " })).toEqual(["updateProfile", { firstName: "A", lastName: "B" }]);
    expect(await acc.confirmTotp("123 456")).toEqual(["confirmTotp", "123456"]);
    expect(await acc.confirmEmailMfa("12 34")).toEqual(["confirmEmailMfa", "1234"]);
    expect(() => acc.disableMfa({})).toThrow(DomainError);
    expect(await acc.disableMfa({ code: "1" })).toEqual(["disableMfa", { code: "1" }]);
    expect(await acc.activity(2)).toEqual(["activity", { page: 2, pageSize: 20 }]);
    expect(await acc.requestDeletion("  why ")).toEqual(["requestDeletion", "why"]);
    expect(() => acc.updateNotificationPreferences({ smsEnabled: true, phoneE164: "699" })).toThrow(DomainError);
    expect(await acc.updateNotificationPreferences({ smsEnabled: true, phoneE164: "+237699000000" })).toEqual(["updateNotificationPreferences", { smsEnabled: true, phoneE164: "+237699000000" }]);
    for (const k of ["me", "sessions", "logoutAll", "mfaStatus", "startTotp", "startEmailMfa", "legalAcceptances", "invitations", "requestDataExport", "deletionRequest", "cancelDeletion", "notificationPreferences"] as const) {
      expect(await (acc[k] as () => Promise<unknown>)()).toEqual([k]);
    }
    expect(await acc.revokeSession("s")).toEqual(["revokeSession", "s"]);
    expect(await acc.acceptInvitation("i")).toEqual(["acceptInvitation", "i"]);
    expect(await acc.declineInvitation("i")).toEqual(["declineInvitation", "i"]);
  });
});

describe("workspace use cases", () => {
  it("checks membership before switching", async () => {
    const repo: WorkspaceRepository = { getContext: vi.fn(async () => makeContext()), switchOrganization: vi.fn(async () => undefined) };
    const w = workspaceUseCases(repo);
    const ctx = await w.load({ organizationId: "org-1" });
    await expect(w.switchOrganization(ctx, "org-x")).rejects.toMatchObject({ code: "NOT_ORG_MEMBER", denial: "permission" });
    await w.switchOrganization(ctx, "org-2");
    expect(repo.switchOrganization).toHaveBeenCalledWith("org-2");
    await w.load();
    expect(repo.getContext).toHaveBeenLastCalledWith({});
  });
});

describe("billing use cases", () => {
  const repo = (url: string): BillingRepository => ({
    subscription: vi.fn(),
    invoices: vi.fn(async () => ({ items: [], count: 0, hasNext: false, hasPrevious: false })),
    usage: vi.fn(),
    devices: vi.fn(),
    revokeDevice: vi.fn(),
    payments: vi.fn(),
    quote: vi.fn(),
    checkout: vi.fn(async () => ({ checkoutUrl: url, transactionId: "t" })),
    verifyPayment: vi.fn(),
    scheduleDowngrade: vi.fn(),
    cancelDowngrade: vi.fn(),
    cancel: vi.fn(),
  });
  const req = { planCode: "PLAN_ESSENTIEL", billingCycle: "MONTHLY" as const, method: "mobile_money" as const, phone: "+237 699 000 000", countryCode: "CM", returnUrl: "https://x/y" };

  it("validates the mobile-money number and the provider URL", async () => {
    const ok = repo("https://pay.example/checkout");
    const b = billingUseCases(ok);
    await expect(b.checkout("o", { ...req, phone: "12" })).rejects.toMatchObject({ code: "INVALID_PHONE" });
    await expect(b.checkout("o", req)).resolves.toMatchObject({ checkoutUrl: "https://pay.example/checkout" });
    expect(ok.checkout).toHaveBeenCalledWith("o", expect.objectContaining({ phone: "+237699000000" }));
    await expect(billingUseCases(repo("javascript:alert(1)")).checkout("o", { ...req, method: "card" })).rejects.toMatchObject({ code: "INVALID_CHECKOUT_URL" });
    await b.invoices("o", 2);
    expect(ok.invoices).toHaveBeenCalledWith("o", { page: 2, pageSize: 20 });
    await b.revokeDevice("o", "d", "  lost ");
    expect(ok.revokeDevice).toHaveBeenCalledWith("o", "d", "lost");
    b.subscription("o");
    b.usage("o");
    b.devices("o");
    b.payments(1);
    b.quote("o", "P", "YEARLY");
    b.verifyPayment("p");
    expect(ok.verifyPayment).toHaveBeenCalledWith("p");
  });
});

describe("catalog and notifications use cases", () => {
  it("returns an empty release when a platform has none", async () => {
    const repo: CatalogRepository = {
      plans: vi.fn(async () => [{ code: "b", tierRank: 2 }, { code: "a", tierRank: 1 }] as never),
      legalIdentity: vi.fn(),
      currentEula: vi.fn(),
      latestRelease: vi.fn(async (p: "windows" | "linux") => {
        if (p === "linux") throw new Error("404");
        return { platform: p, version: "1.0", downloadUrl: "u", sha256: "s", publishedAt: "d", notes: null };
      }),
      health: vi.fn(),
      features: vi.fn(),
    };
    const c = catalogUseCases(repo);
    expect((await c.plans()).map((p) => p.code)).toEqual(["a", "b"]);
    const [win, linux] = await c.latestReleases();
    expect(win?.version).toBe("1.0");
    expect(linux).toMatchObject({ platform: "linux", version: null });
    c.legalIdentity();
    c.currentEula();
    c.health();
    c.features();
    expect(repo.features).toHaveBeenCalled();
  });

  it("delegates notification calls with paging", async () => {
    const repo = new Proxy({} as NotificationRepository, { get: (_t, p) => (p === "then" ? undefined : vi.fn(async (...a: unknown[]) => [p, ...a])) });
    const n = notificationUseCases(repo);
    expect(await n.list(3, true)).toEqual(["list", { page: 3, pageSize: 20, unreadOnly: true }]);
    expect(await n.markRead("x")).toEqual(["markRead", "x"]);
    expect(await n.unsubscribePush("e")).toEqual(["unsubscribePush", "e"]);
    expect(await n.subscribePush({ endpoint: "e", keys: { p256dh: "p", auth: "a" } })).toEqual(["subscribePush", { endpoint: "e", keys: { p256dh: "p", auth: "a" } }]);
    for (const k of ["unreadCount", "markAllRead", "webPushPublicKey"] as const) expect(await n[k]()).toEqual([k]);
  });
});
