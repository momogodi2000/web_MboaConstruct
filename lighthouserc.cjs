/**
 * Lighthouse CI budget for the public site (Sprint 18 gate). Run through `npm run lighthouse`,
 * which starts the production build and the mock API first (scripts/lighthouse.mjs).
 * Lighthouse 12+ no longer has a PWA category: installability is checked by Playwright
 * (tests/e2e/sprint-18/pwa-consent.spec.ts, Chrome's own installability check over CDP).
 */
const port = Number(process.env.LHCI_PORT ?? 3200);
const pages = ["/fr", "/en", "/fr/pricing", "/fr/solutions", "/fr/solutions/projects", "/fr/documentation", "/fr/trust", "/fr/login"];

module.exports = {
  ci: {
    collect: {
      url: pages.map((p) => `http://localhost:${port}${p}`),
      // Three runs per page, asserted on the median: one run is too noisy on a shared machine.
      numberOfRuns: Number(process.env.LHCI_RUNS ?? 3),
      settings: {
        chromeFlags: "--headless=new --no-sandbox --disable-gpu",
        // Default Lighthouse mobile profile (simulated slow 4G, 4x CPU slowdown).
        onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      },
    },
    assert: {
      assertions: {
        "categories:performance": ["error", { minScore: 0.9, aggregationMethod: "median-run" }],
        "categories:accessibility": ["error", { minScore: 0.95, aggregationMethod: "median-run" }],
        "categories:best-practices": ["error", { minScore: 0.95, aggregationMethod: "median-run" }],
        "categories:seo": ["error", { minScore: 0.95, aggregationMethod: "median-run" }],
      },
    },
    upload: { target: "filesystem", outputDir: "reports/lighthouse" },
  },
};
