// Lighthouse CI on the public pages of the production build (run `npm run build` first).
// Starts the mock API and `next start` on their own ports, runs lhci collect + assert + upload
// (reports/lighthouse), prints the scores, then stops both servers. Chrome is Playwright's.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { pageFunctions } from "lighthouse/core/lib/page-functions.js";
import { root } from "./contracts.mjs";

const MOCK_PORT = Number(process.env.LHCI_MOCK_PORT ?? 8766);
const PORT = Number(process.env.LHCI_PORT ?? 3200);
if (!existsSync(resolve(root, ".next/BUILD_ID"))) {
  console.error("No production build: run npm run build first.");
  process.exit(1);
}

const children = [];
// Node itself is spawned directly (its path may contain spaces); only npx needs a shell on Windows.
const start = (cmd, args, env, shell = false) => {
  const child = spawn(cmd, args, { cwd: root, env: { ...process.env, ...env }, stdio: ["ignore", "ignore", "inherit"], shell });
  children.push(child);
  return child;
};
const stop = () => {
  for (const c of children) {
    if (c.exitCode !== null) continue;
    // Synchronous: process.exit() follows, and an async spawn would never run (orphan servers).
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
    else c.kill("SIGTERM");
  }
};
process.on("exit", stop);

async function waitFor(url, ms = 120_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`timeout waiting for ${url}`);
}

const lhci = (args) =>
  new Promise((ok) => {
    const p = spawn(process.execPath, [resolve(root, "node_modules/@lhci/cli/src/cli.js"), ...args], { cwd: root, stdio: "inherit", env: { ...process.env, LHCI_PORT: String(PORT) } });
    p.on("exit", (code) => ok(code ?? 1));
  });

/**
 * Lighthouse's 4x CPU slowdown assumes a desktop-class host (BenchmarkIndex >= 1000, the
 * threshold under which Lighthouse warns that scores are unreliable). On a slower or busy host
 * the slowdown is scaled down so the emulated device stays the same (docs/throttling.md,
 * "calibrating the CPU slowdown multiplier"). The index is measured with Lighthouse's own
 * benchmark, right before each run, in the same browser.
 */
const REFERENCE_INDEX = 1000;
async function cpuMultiplier(executablePath) {
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage();
    const index = await page.evaluate(`(${pageFunctions.computeBenchmarkIndex.toString()})()`);
    return { index: Math.round(index), multiplier: Math.round(4 * Math.min(1, index / REFERENCE_INDEX) * 100) / 100 };
  } finally {
    await browser.close();
  }
}

async function portBusy(port) {
  try {
    await fetch(`http://127.0.0.1:${port}/`);
    return true;
  } catch {
    return false;
  }
}

let code = 1;
try {
  // Never measure a server this script did not start (stale run, another checkout).
  for (const p of [MOCK_PORT, PORT]) if (await portBusy(p)) throw new Error(`port ${p} is already in use`);
  start(process.execPath, ["tests/e2e/mock-api/server.ts"], { MOCK_API_PORT: String(MOCK_PORT) });
  start("npx", ["next", "start", "-p", String(PORT)], {
    API_BASE_URL: `http://127.0.0.1:${MOCK_PORT}`,
    NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
    SESSION_COOKIE_SECURE: "false",
    NEXT_PUBLIC_GA_MEASUREMENT_ID: "",
  }, process.platform === "win32");
  await waitFor(`http://127.0.0.1:${MOCK_PORT}/__mock/health`);
  await waitFor(`http://localhost:${PORT}/fr`);
  // Warm the server (first render compiles nothing in production, but primes the data cache).
  for (const p of ["/fr", "/en", "/fr/pricing", "/fr/solutions"]) await fetch(`http://localhost:${PORT}${p}`);
  // Prefer Playwright's headless shell: the full browser in --headless=new intermittently loses
  // the navigation trace (NO_NAVSTART) on a loaded Windows machine.
  const full = chromium.executablePath();
  const shellPath = resolve(dirname(dirname(dirname(full))), basename(dirname(dirname(full))).replace("chromium-", "chromium_headless_shell-"), process.platform === "win32" ? "chrome-headless-shell-win64/chrome-headless-shell.exe" : "chrome-headless-shell-linux64/chrome-headless-shell");
  const chromePath = existsSync(shellPath) ? shellPath : full;
  // One page at a time, so a failed trace (NO_NAVSTART on a busy machine) is retried for that
  // page only instead of stopping the whole collection.
  const { ci } = (await import("../lighthouserc.cjs")).default;
  code = 0;
  // Each page is measured `numberOfRuns` times (one run per lhci call) and asserted on the
  // median run; a run whose trace is lost (NO_NAVSTART, frequent when the host is saturated by
  // other gates) is retried after a growing pause, up to 2 extra attempts per wanted run.
  const runs = ci.collect.numberOfRuns;
  let first = true;
  for (const url of ci.collect.url) {
    let ok = 0;
    let attempts = 0;
    while (ok < runs && attempts < runs * 3) {
      if (attempts > ok) await new Promise((r) => setTimeout(r, 3000 * (attempts - ok)));
      attempts += 1;
      const cpu = await cpuMultiplier(chromePath);
      console.log(`${new URL(url).pathname}: benchmark index ${cpu.index}, CPU slowdown ${cpu.multiplier}x`);
      const c = await lhci(["collect", `--settings.chromePath=${chromePath}`, `--settings.throttling.cpuSlowdownMultiplier=${cpu.multiplier}`, `--url=${url}`, "--numberOfRuns=1", ...(first ? [] : ["--additive"])]);
      if (c === 0) {
        ok += 1;
        first = false;
      }
    }
    if (ok < runs) code = 1;
  }
  if (code === 0) {
    await lhci(["upload"]);
    code = await lhci(["assert"]);
  }
  const dir = resolve(root, ".lighthouseci");
  if (existsSync(dir)) {
    for (const f of readdirSync(dir).filter((n) => n.startsWith("lhr-") && n.endsWith(".json"))) {
      const lhr = JSON.parse(readFileSync(resolve(dir, f), "utf8"));
      const s = Object.fromEntries(Object.entries(lhr.categories).map(([k, v]) => [k, Math.round(v.score * 100)]));
      console.log(`${new URL(lhr.finalDisplayedUrl ?? lhr.finalUrl).pathname.padEnd(26)} perf ${s.performance}  a11y ${s.accessibility}  bp ${s["best-practices"]}  seo ${s.seo}  (index ${Math.round(lhr.environment.benchmarkIndex)}, CPU ${lhr.configSettings.throttling.cpuSlowdownMultiplier}x)`);
    }
  }
} catch (e) {
  console.error(e);
  code = 1;
} finally {
  stop();
}
process.exit(code);
