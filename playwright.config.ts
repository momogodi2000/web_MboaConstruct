import { defineConfig, devices } from "@playwright/test";

const MOCK_PORT = Number(process.env.MOCK_API_PORT ?? 8765);
const WEB_PORT = Number(process.env.E2E_PORT ?? 3100);

/**
 * E2E against the production build (`next build` first) and the mock Django API. No real
 * backend or database is involved.
 */
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    locale: "fr-FR",
    timezoneId: "Africa/Douala",
    trace: "retain-on-failure",
    // page.route() cannot see requests a service worker handles; only the PWA spec allows one.
    serviceWorkers: "block",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: "**/sprint-13/performance.spec.ts" },
    // Timing budgets run alone, after the rest of the suite: with other workers busy they
    // measure the machine, not the app.
    { name: "performance", use: { ...devices["Desktop Chrome"] }, testMatch: "**/sprint-13/performance.spec.ts", fullyParallel: false, dependencies: ["chromium"] },
  ],
  webServer: [
    {
      command: "node tests/e2e/mock-api/server.ts",
      url: `http://127.0.0.1:${MOCK_PORT}/__mock/health`,
      env: { MOCK_API_PORT: String(MOCK_PORT) },
      reuseExistingServer: !process.env.CI,
      stdout: "ignore",
      stderr: "pipe",
    },
    {
      command: `npx next start -p ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}/fr`,
      env: {
        API_BASE_URL: `http://127.0.0.1:${MOCK_PORT}`,
        NEXT_PUBLIC_SITE_URL: `http://localhost:${WEB_PORT}`,
        SESSION_COOKIE_SECURE: "false",
        // Analytics enabled with a test ID: the consent specs check nothing loads before consent.
        NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-TEST123456",
      },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
    },
  ],
});
