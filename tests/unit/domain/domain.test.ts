import { describe, expect, it } from "vitest";
import { usageLevel, usagePercent } from "@/domain/billing/types";
import { sortPlans, type Plan } from "@/domain/catalog/types";
import { displayName } from "@/domain/identity/types";
import { safeActionPath } from "@/domain/notifications/types";
import { denialFromCode, DENIAL_REASONS, showsUpgrade } from "@/domain/shared/denial";
import { DomainError, isDomainError } from "@/domain/shared/errors";
import { isLocale, pickLang } from "@/domain/shared/locale";
import { compareDecimal, formatMoney } from "@/domain/shared/money";
import { emptyPage } from "@/domain/shared/page";
import { ifMatch } from "@/domain/shared/versioned";
import { activeRole, anyAllowed, canOpenAdmin, canOpenSuperAdmin, canSeeBilling, featureDecision, isExternalGuest, isReadOnly } from "@/domain/workspace/access";
import { dashboardKind } from "@/domain/workspace/dashboards";
import { moduleBySlug, moduleNavigation } from "@/domain/workspace/modules";
import { makeContext } from "../fixtures";

describe("denial reasons (WE §14)", () => {
  it.each([
    ["DESKTOP_EXCLUSIVE", "desktop_exclusive"],
    ["FEATURE_UNAVAILABLE", "unavailable"],
    ["SUBSCRIPTION_INACTIVE", "suspended"],
    ["SUBSCRIPTION_SUSPENDED", "suspended"],
    ["PLAN_UPGRADE_REQUIRED", "plan"],
    ["LIMIT_NOT_INCLUDED", "plan"],
    ["CREATION_LIMIT_REACHED", "quota"],
    ["CONSUMPTION_QUOTA_EXHAUSTED", "quota"],
    ["ROLE_DENIED", "permission"],
    ["portal_only_role", "permission"],
    ["NOT_SHARED_WITH_GUEST", "permission"],
  ])("%s → %s", (code, reason) => expect(denialFromCode(code)).toBe(reason));

  it("non-denial codes map to null", () => {
    expect(denialFromCode("VERSION_CONFLICT")).toBeNull();
    expect(denialFromCode("")).toBeNull();
    expect(denialFromCode(null)).toBeNull();
    expect(DENIAL_REASONS).toHaveLength(6);
  });

  it("only a plan denial for an internal user shows an upgrade path", () => {
    expect(showsUpgrade("plan", false)).toBe(true);
    expect(showsUpgrade("plan", true)).toBe(false);
    expect(showsUpgrade("desktop_exclusive", false)).toBe(false);
  });
});

describe("DomainError", () => {
  it("collects field messages and keeps the first per field", () => {
    const e = new DomainError({ kind: "validation", status: 400, code: "X", message: "m", fieldErrors: [
      { field: "email", code: "A", message: "first" },
      { field: "email", code: "B", message: "second" },
      { field: null, code: "C", message: "general" },
    ] });
    expect(e.fieldMessages()).toEqual({ email: "first", _: "general" });
    expect(isDomainError(e)).toBe(true);
    expect(isDomainError(new Error("x"))).toBe(false);
    expect(e.currentVersion).toBeNull();
  });
});

describe("money", () => {
  it("formats XAF without decimals and groups thousands", () => {
    expect(formatMoney({ amount: "75000.00", currency: "XAF" }, "fr")).toBe("75 000 XAF");
    expect(formatMoney({ amount: "1234567.5", currency: "EUR" }, "en")).toBe("1,234,567.50 EUR");
    expect(formatMoney({ amount: "-0042.1", currency: "eur" }, "fr")).toBe("-42,10 EUR");
  });
  it("compares decimal strings exactly", () => {
    expect(compareDecimal("10.10", "10.1")).toBe(0);
    expect(compareDecimal("9.99", "10")).toBe(-1);
    expect(compareDecimal("100", "99.999")).toBe(1);
    expect(compareDecimal("-1", "1")).toBe(-1);
    expect(compareDecimal("-2", "-1")).toBe(-1);
    expect(compareDecimal("0.20", "0.199")).toBe(1);
  });
});

describe("small value helpers", () => {
  it("locale and page helpers", () => {
    expect(isLocale("fr")).toBe(true);
    expect(isLocale("de")).toBe(false);
    expect(pickLang("en", "bonjour", "hello")).toBe("hello");
    expect(pickLang("en", "bonjour", "")).toBe("bonjour");
    expect(pickLang("fr", null, null)).toBe("");
    expect(emptyPage()).toEqual({ items: [], count: 0, hasNext: false, hasPrevious: false });
    expect(ifMatch({ version: 7 })).toBe('"7"');
    expect(displayName({ firstName: "", lastName: "", email: "a@b.c" })).toBe("a@b.c");
    expect(displayName({ firstName: "Ada", lastName: "Lovelace", email: "a@b.c" })).toBe("Ada Lovelace");
  });

  it("only relative in-app notification links are followed", () => {
    expect(safeActionPath("/workspace/1")).toBe("/workspace/1");
    expect(safeActionPath("//evil.example.com")).toBeNull();
    expect(safeActionPath("https://evil.example.com")).toBeNull();
    expect(safeActionPath("/\\evil")).toBeNull();
  });

  it("usage levels: 80 % warning, 100 % exhausted, negative unlimited", () => {
    const m = (used: number, limit: number) => ({ id: "x", resource: "projects", used, limit });
    expect(usageLevel(m(1, 10))).toBe("ok");
    expect(usageLevel(m(8, 10))).toBe("warning");
    expect(usageLevel(m(10, 10))).toBe("exhausted");
    expect(usageLevel(m(3, -1))).toBe("unlimited");
    expect(usageLevel(m(1, 0))).toBe("exhausted");
    expect(usageLevel(m(0, 0))).toBe("ok");
    expect(usagePercent(m(15, 10))).toBe(100);
    expect(usagePercent(m(1, -1))).toBe(0);
  });

  it("plans sort by tier", () => {
    const p = (code: string, tierRank: number) => ({ code, tierRank }) as Plan;
    expect(sortPlans([p("c", 3), p("a", 0), p("b", 1)]).map((x) => x.code)).toEqual(["a", "b", "c"]);
  });
});

describe("workspace access (display only)", () => {
  const ctx = makeContext();

  it("reads and writes are decided separately", () => {
    expect(featureDecision(ctx, "M3-01")).toEqual({ allowed: true, denial: null, reasonCode: "ALLOWED" });
    expect(featureDecision(ctx, "M3-05", true)).toMatchObject({ allowed: false, denial: "desktop_exclusive" });
    expect(featureDecision(ctx, "M9-01")).toMatchObject({ allowed: false, denial: "plan" });
    expect(featureDecision(ctx, "NOPE")).toMatchObject({ allowed: false, denial: "permission", reasonCode: "UNKNOWN_FEATURE" });
    expect(featureDecision(ctx, "M3-01", true).allowed).toBe(true);
    expect(anyAllowed(ctx, ["M9-01", "M3-01"])).toBe(true);
    expect(anyAllowed(ctx, ["M9-01"])).toBe(false);
  });

  it("roles and areas", () => {
    expect(activeRole(ctx)).toBe("CP");
    expect(activeRole(makeContext({ activeOrganization: null, user: { ...ctx.user, isPlatformAdmin: true } }))).toBe("SA");
    expect(activeRole(makeContext({ activeOrganization: null }))).toBeNull();
    expect(isExternalGuest("CLI")).toBe(true);
    expect(isExternalGuest("CP")).toBe(false);
    expect(isExternalGuest(null)).toBe(false);
    expect(canOpenAdmin(ctx)).toBe(false);
    expect(canOpenAdmin(makeContext({}, "AO"))).toBe(true);
    expect(canSeeBilling(makeContext({}, "AO"))).toBe(true);
    expect(canOpenSuperAdmin(ctx)).toBe(false);
    expect(isReadOnly(ctx)).toBe(false);
    expect(isReadOnly(makeContext({ subscription: { ...ctx.subscription!, readOnly: true } }))).toBe(true);
  });

  it("navigation: open, locked with the most useful reason, hidden", () => {
    const nav = Object.fromEntries(moduleNavigation(ctx).map((m) => [m.code, m]));
    expect(nav.M3).toMatchObject({ state: "open", allowedFeatures: ["M3-01", "M3-05"] });
    expect(nav.M2).toMatchObject({ state: "locked", denial: "desktop_exclusive" });
    expect(nav.M9).toMatchObject({ state: "locked", denial: "plan" });
    expect(nav.M7).toMatchObject({ state: "locked", denial: "unavailable" });
    expect(nav.M12).toMatchObject({ state: "hidden", denial: "permission" });
    expect(nav.M5).toMatchObject({ state: "hidden", denial: null });
    expect(moduleBySlug("finance")?.code).toBe("M6");
    expect(moduleBySlug("nope")).toBeNull();
  });

  it("dashboards per role", () => {
    expect(dashboardKind("CP")).toBe("project_manager");
    expect(dashboardKind("STR")).toBe("subcontractor");
    expect(dashboardKind("XX")).toBeNull();
    expect(dashboardKind(null)).toBeNull();
  });
});
