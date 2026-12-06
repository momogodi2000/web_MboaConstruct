import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test as base } from "@playwright/test";

export const PASSWORD = "Demo-Passw0rd!";
export const MOCK = `http://127.0.0.1:${process.env.MOCK_API_PORT ?? 8765}`;
export const ORG_SAWA = "11111111-1111-4111-8111-111111111111";
export const ORG_WOURI = "22222222-2222-4222-8222-222222222222";
export const ORG_RO = "33333333-3333-4333-8333-333333333333";
export const PROJECT_A = "aaaaaaaa-0000-4000-8000-000000000001";

/** Signs in through the BFF (same path as the login form) so the httpOnly cookies are set. */
export async function signIn(page: Page, email: string) {
  const res = await page.request.post("/api/session/login", {
    headers: { "x-ce-csrf": "1", "content-type": "application/json" },
    data: { email, password: PASSWORD },
  });
  expect(res.status(), await res.text()).toBe(200);
}

/** Session id of the signed-in user in the mock API (decoded from the access-token cookie). */
export async function mockSession(page: Page): Promise<string> {
  const cookie = (await page.context().cookies()).find((c) => c.name === "ce_at");
  if (!cookie) throw new Error("not signed in");
  const claims = JSON.parse(Buffer.from(cookie.value.split(".")[1]!, "base64url").toString("utf8")) as { sid: string };
  return claims.sid;
}

/** Changes the signed-in user's mock world, as the desktop app or another user would. */
export async function mutateWorld(page: Page, body: { op: "push" | "set" | "patch"; key: string; value: unknown; match?: Record<string, unknown> }) {
  const sid = await mockSession(page);
  const res = await page.request.post(`${MOCK}/__mock/world/${sid}`, { data: body });
  expect(res.ok()).toBeTruthy();
}

/** WCAG 2.1 A/AA scan: zero serious or critical violations. */
export async function expectAccessible(page: Page, label?: string) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const summary = bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`);
  expect(summary, `axe violations on ${label ?? page.url()}`).toEqual([]);
}

/** GA4 test ID the e2e web server runs with (analytics on, behind the consent banner). */
export const GA_ID = "G-TEST123456";

/**
 * Every test starts with a stored "analytics refused" choice so the consent banner never covers
 * the page; the consent specs opt out with `test.use({ consentPreset: "none" })`.
 */
export const test = base.extend<{ consentPreset: "rejected" | "none" }>({
  consentPreset: ["rejected", { option: true }],
  context: async ({ context, consentPreset }, provide) => {
    if (consentPreset === "rejected") {
      await context.addInitScript(() => {
        try {
          if (!window.localStorage.getItem("ce_consent")) {
            window.localStorage.setItem("ce_consent", JSON.stringify({ analytics: false, decidedAt: new Date().toISOString(), version: 1 }));
          }
        } catch {
          /* opaque origins (about:blank) have no storage */
        }
      });
    }
    await provide(context);
  },
});
export { expect };
