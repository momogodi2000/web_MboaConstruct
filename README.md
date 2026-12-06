# ConstructEase Pro — web platform

Next.js (App Router) web platform of ConstructEase Pro: public website, account portal,
professional workspace, external-guest portals (client, supplier, subcontractor), organization
administration and Super Admin console. The Django API (`../backend`) is the only source of
truth; the desktop application (`../desktop`) shares the same accounts and data.

Standard: `documentation/docs/architecture/WEB_CLEAN_ARCHITECTURE.md`. Scope:
`MASTER_PROMPT_WEB_EXPANSION.md` and `REPLAN_V6.md` §3 Sprint 14.

## Requirements

- Node.js 24.11+ and npm 11 (versions are pinned; `package-lock.json` is committed).
- For e2e: `npx playwright install chromium`.

## Getting started

```bash
cp .env.example .env.local   # fill in real values locally; never commit .env files
npm ci
npm run dev                  # http://localhost:3000 (expects the Django API at API_BASE_URL)
```

| Variable | Purpose |
| --- | --- |
| `API_BASE_URL` | Django origin, server-side only (BFF, server components). |
| `NEXT_PUBLIC_SITE_URL` | Public origin of this site (metadata). |
| `NEXT_PUBLIC_DESKTOP_DOWNLOAD_URL` | Where "download the desktop app" points (default `/fr/downloads`). |
| `NEXT_PUBLIC_DESKTOP_URL_SCHEME` | Optional custom URL scheme to open the desktop app (blank = hidden). |
| `SESSION_COOKIE_SECURE` | Blank = Secure, `__Host-` cookies everywhere except `next dev`; `false` only for a local HTTP build. |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | GA4 ID from the owner; blank disables analytics (no banner, no Google host in the CSP). |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Optional Web Push fallback key; the API's own key (`GET /notifications/web-push/`) wins. |

## Architecture

```
src/
  domain/          entities, value objects, ports, access rules (framework-free)
  application/     use cases (framework-free)
  infrastructure/  typed API client, envelope + error mapping, repositories, BFF handlers
  presentation/    design system, shells, screens, hooks, i18n navigation
  di/              composition roots (server, browser, BFF)
  shared/          generated tokens, translations (fr default, en)
  app/             Next.js routes (thin) and route handlers
  proxy.ts         nonce CSP, protected-route guard, token refresh before render
```

Layer rules are enforced in the gate by `eslint-plugin-boundaries`, `no-restricted-imports`
(no framework packages in domain/application) and `dependency-cruiser` (no cycles, same
direction rules). `tests/unit/architecture.test.ts` proves a forbidden import fails the lint.

**Sessions (BFF).** The browser never holds a token. `/api/session/*` route handlers call
Django's login/MFA/refresh/logout and keep the JWT pair in httpOnly, SameSite=Lax cookies.
`/api/bff/<path>` forwards allow-listed Django paths (`api/v1/`, `api/health/`) with the
bearer token and `X-Client-Surface: WEB`; unsafe calls need the `x-ce-csrf` header and a
same-origin `Origin`. `proxy.ts` refreshes an access token close to expiry before a protected
page renders and sets a per-request nonce CSP.

**Access display.** `GET /workspace/context/` gives the effective feature map; navigation,
module pages and buttons are derived from it for display only — the API decides every call.
The six denial reasons (permission, plan, quota, desktop-exclusive, suspended, unavailable)
each have their own screen; desktop-exclusive is an explanation with the download link,
never a paywall; guests never see an upgrade path.

**Concurrency.** Critical records carry `version`; writes send `If-Match` and a 409 shows
the conflict with a reload, never last-write-wins.

## Areas

| Route | Who | Content |
|---|---|---|
| `/[locale]` (public) | everyone | site, offers, downloads, legal, sign-in, registration |
| `/account/*` | any signed-in user | profile, security (MFA, sessions), invitations, notifications, privacy, payments |
| `/workspace/[orgId]/*` | organization members and guests | role dashboard, modules from the feature map, projects, notifications |
| `/workspace/[orgId]/portal/*` | members and guests, per feature (M5-01, M5-07, M6-01…M6-03, M6-09, M7-02) | shared documents and review stamps, discussions, approvals (stamps, work statements, purchase orders), invoices (draft/submit/approve/pay, If-Match notes edit) and work statements, payment history with PDF receipts; guests see only what is shared with them |
| `/workspace/[orgId]/operations/*` | project team, per feature (M3-03, M3-01, M4-01, M4-13, M4-17, M5-05/06, M6-04, M6-10, M6-12) | tasks (status moves by CP/ING/TEC, creation by CP, paged schedule with `?project=`), site diary (daily reports submit/approve/reject) and HSE incidents, non-conformities with corrective actions, financial follow-up (budget, 80/90/100 % alerts, invoicing, retention, read-only expense journal), document approval circuits with If-Match step decisions |
| `/workspace/[orgId]/insights/*` | per feature (M14-01…M14-05, M9-01, M9-03, M10-01/02, M12-05, M12-06, M13-02, M13-05, M13-06) | executive dashboards (portfolio KPIs, project dashboard, SVG S-curve with its data table, risk-matrix plan denial), AI budget anomalies (read-only) and delay prediction, light BIM viewer (three.js, code-split, storey isolation, element and storey tables as the accessible equivalent), workforce qualifications with expiry alerts and leave decisions, compliance checklists per phase and the bank guarantee register |
| `/admin/[orgId]/*` | AO only (web-only) | members and seats (If-Match role changes), invitations, roles, security policy, devices, subscription and invoices (hosted checkout), audit log, organization profile |
| `/super-admin/*` | platform staff (web-only) | sections follow the sub-role (`domain/platform/capabilities.ts`, mirrors `apps/core/rbac.py`): organizations, transactions, refunds (four eyes), pro formas, coupons, payment kill switches, desktop releases, feature availability, overrides, device revocation, deletion requests, backups, health, audit |

## Generated code

| Command | What |
| --- | --- |
| `npm run contracts:sync` | Copies the backend's `docs/api/openapi.yml` **from git** (the newer of `develop` and `origin/develop`, never the backend working tree; override with `BACKEND_CONTRACT_REF`) and `documentation/docs/design/tokens.json` into `contracts/` (the web repo is standalone). |
| `npm run api:generate` / `api:check` | Typed client types from `contracts/openapi.yml`; the check fails when stale or when the vendored copy drifts from the backend. |
| `npm run theme:generate` / `theme:check` | CSS variables and TS tokens from `contracts/tokens.json` (single source with the desktop). |

**PWA and Web Push (Sprint 18).** `public/sw.js` is registered on every page of a production
build. It precaches, per version, the offline pages (`/fr/offline`, `/en/offline`), the icons and
the CSS/fonts of the offline pages; it caches `/_next/static/*` (content-hashed) cache-first;
navigations are network-first and never cached (offline → the offline page of the locale);
`/api/*` (BFF, session) and everything else is not handled at all. A new version waits until the
user accepts the "update available" prompt; activation deletes older caches. Push: it shows
notifications and opens same-origin links only. The manifest is per locale
(`/fr/manifest.webmanifest`); icons come from `documentation/logo/` (`npm run icons:generate`).

**SEO (Sprint 18).** `sitemap.xml` and `robots.txt` (`src/app/sitemap.ts`, `robots.ts`), canonical
URLs and fr/en/x-default alternates on every public page (`presentation/seo/metadata.ts`),
generated Open Graph image per locale, JSON-LD (Organization from the legal identity,
SoftwareApplication with offers from the catalog only, BreadcrumbList, FAQPage); private areas
send `noindex` (metadata and `X-Robots-Tag`). Public data is fetched through `publicContainer`
(anonymous, Next data cache, 300 s revalidation).

**Analytics (Sprint 18).** GA4 with Consent Mode v2: nothing is loaded before the visitor
accepts (fr/en banner: accept, reject, customize; reopen from the footer); ads are never
granted; automatic page views are off and page views are sent for public pages only; entering
an authenticated area sets `ga-disable-<ID>`, and the CSP of those areas does not allow the
Google hosts at all.

Fonts (Montserrat, Inter) are self-hosted through `@fontsource-variable/*`; no runtime call
to Google.

## Quality gate

```bash
npm run gate
```

runs: theme and API checks → `lint` (ESLint incl. boundaries, dependency-cruiser, i18n key
parity) → `typecheck` → `test:coverage` (Vitest + Testing Library; thresholds 70 % lines
overall, 90 % on domain and application) → `build` → `perf:bundle` (client JS budget) → `e2e` (Playwright on the production
build against the mock API, with `@axe-core/playwright`: zero serious/critical WCAG 2.1 AA
violations) → `lighthouse` (Lighthouse CI on the public pages: Performance ≥ 90,
Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 95; reports in `reports/lighthouse`). The same
gate runs in `.github/workflows/web-ci.yml`, plus `npm audit --audit-level=high` and CodeQL.

### Performance (Sprint 13)

`npm run perf:bundle` measures every client chunk of the production build (raw and gzip) and
fails above 900 KB gzip in total or 250 KB for one chunk. `tests/e2e/sprint-13/performance.spec.ts`
measures TTFB, DOMContentLoaded, load, LCP and JavaScript transferred per route on `next start`,
checks that three.js loads only on the BIM page, and pages through the 500-task schedule
(100 rows per page, the API maximum). Results go to `test-results/perf/*.json`.

### E2E mock API

`tests/e2e/mock-api/server.ts` is a small Node server standing in for Django (no database).
Each sign-in gets an isolated copy of the seed world, so tests run in parallel. Test personas
(all with the test password `Demo-Passw0rd!`, MFA code `123456`):

| E-mail | Role |
| --- | --- |
| `cp@demo.cm` | Project manager (CP) in BTP Sawa, client (CLI) in Immobilière du Wouri |
| `ao@demo.cm` | Organization administrator (AO) |
| `ing@`, `fin@`, `doc@`, `tec@demo.cm` | Engineer, finance, document controller, technician |
| `cli@`, `fou@`, `str@demo.cm` | External guests: client, supplier, subcontractor |
| `mfa@demo.cm` | Project manager with e-mail MFA |
| `ro@demo.cm` | Project manager in a read-only subscription |
| `new@demo.cm` | No organization, one pending invitation |
| `sa@demo.cm` | Platform owner (Super Admin) |
| `fm@`, `rm@`, `sup@demo.cm` | Super Admin sub-roles: finance manager, release manager, support agent |

`/__mock/*` control endpoints (reset, failure injection, world edits for shared-data
scenarios with the desktop) are reachable only on the mock port, never through the BFF.

## Branches

`main` (initial), `develop` (integration), feature branches `feat/sprint-14-<phase>`,
`feat/sprint-NN-web-<slug>`, merged `--no-ff` into `develop` when the gate passes; from Sprint 18
the feature branch and `develop` are pushed to `origin`. `main` is never touched here.

Built by ETS MONTHE NETWORK.
