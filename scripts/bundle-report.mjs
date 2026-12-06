#!/usr/bin/env node
/**
 * Client bundle report and budget (Sprint 13). Reads the production build (`next build`) and
 * measures every client JavaScript chunk raw and gzip-compressed (level 9). Fails when a budget
 * is exceeded. Writes test-results/perf/bundle.json for the sprint report.
 *
 * Budgets: total client JS (all routes, lazy chunks included) and the largest single chunk.
 * Chunks containing three.js are listed; that they load only on the BIM page is checked by
 * tests/e2e/sprint-13/performance.spec.ts (JS transferred per route).
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const BUDGET_TOTAL_GZIP_KB = 900;
const BUDGET_LARGEST_GZIP_KB = 250;
const dir = join(process.cwd(), ".next", "static", "chunks");

function walk(d) {
  return readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") ? [p] : [];
  });
}

const kb = (n) => Math.round((n / 1024) * 10) / 10;
const chunks = walk(dir).map((p) => {
  const buf = readFileSync(p);
  return { file: p.slice(dir.length + 1).replace(/\\/g, "/"), rawKb: kb(buf.length), gzipKb: kb(gzipSync(buf, { level: 9 }).length), three: buf.includes("WebGLRenderer") };
});
chunks.sort((a, b) => b.gzipKb - a.gzipKb);
const report = {
  chunks: chunks.length,
  totalRawKb: kb(chunks.reduce((t, c) => t + c.rawKb * 1024, 0)),
  totalGzipKb: kb(chunks.reduce((t, c) => t + c.gzipKb * 1024, 0)),
  largest: chunks.slice(0, 5),
  threeChunks: chunks.filter((c) => c.three).map((c) => c.file),
  budgets: { totalGzipKb: BUDGET_TOTAL_GZIP_KB, largestGzipKb: BUDGET_LARGEST_GZIP_KB },
};
mkdirSync("test-results/perf", { recursive: true });
writeFileSync("test-results/perf/bundle.json", JSON.stringify(report, null, 2));
console.log(`client JS: ${report.chunks} chunks, ${report.totalRawKb} KB raw, ${report.totalGzipKb} KB gzip; largest ${chunks[0]?.gzipKb ?? 0} KB gzip (${chunks[0]?.file ?? "-"})`);
const errors = [];
if (report.totalGzipKb > BUDGET_TOTAL_GZIP_KB) errors.push(`total ${report.totalGzipKb} KB gzip > ${BUDGET_TOTAL_GZIP_KB} KB`);
if ((chunks[0]?.gzipKb ?? 0) > BUDGET_LARGEST_GZIP_KB) errors.push(`largest chunk ${chunks[0].gzipKb} KB gzip > ${BUDGET_LARGEST_GZIP_KB} KB`);
if (errors.length) {
  console.error(`bundle budget exceeded: ${errors.join("; ")}`);
  process.exit(1);
}
console.log("bundle budget ok");
