#!/usr/bin/env node
/**
 * i18n gate: (1) fr and en have exactly the same keys; (2) every static key used through
 * `const x = useTranslations("ns")` / `await getTranslations("ns")` exists in both files.
 * Template-literal keys are dynamic and are covered by the parity check and the e2e suite.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const messages = (l) => JSON.parse(readFileSync(join(root, "src/shared/i18n/messages", `${l}.json`), "utf8"));
const flat = (obj, prefix = "", out = new Set()) => {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") flat(v, key, out);
    else out.add(key);
  }
  return out;
};
const fr = flat(messages("fr"));
const en = flat(messages("en"));
const problems = [];
for (const k of fr) if (!en.has(k)) problems.push(`missing in en.json: ${k}`);
for (const k of en) if (!fr.has(k)) problems.push(`missing in fr.json: ${k}`);

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(name) && !name.endsWith(".generated.ts")) files.push(p);
  }
};
walk(join(root, "src"));
const decl = /const\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*(?:"([\w.]*)"|\{[^}]*namespace:\s*"([\w.]+)"[^}]*\})?\s*\)/g;
for (const file of files) {
  const src = readFileSync(file, "utf8");
  const vars = new Map();
  for (const m of src.matchAll(decl)) vars.set(m[1], m[2] ?? m[3] ?? "");
  for (const [v, ns] of vars) {
    const use = new RegExp(`\\b${v}(?:\\.(?:rich|markup|raw|has))?\\(\\s*"([\\w.]+)"`, "g");
    for (const m of src.matchAll(use)) {
      if (new RegExp(`\\b${v}\\.has\\(`).test(src.slice(m.index, m.index + v.length + 6))) continue;
      const key = ns ? `${ns}.${m[1]}` : m[1];
      const isBranch = [...fr].some((k) => k.startsWith(`${key}.`));
      if (!fr.has(key) && !isBranch) problems.push(`${relative(root, file)}: unknown key "${key}"`);
    }
  }
}
if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\ni18n check failed: ${problems.length} problem(s).`);
  process.exit(1);
}
console.log(`i18n check passed: ${fr.size} keys in fr/en, ${files.length} files scanned.`);
