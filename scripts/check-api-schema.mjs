// Fails when the generated API types are not in sync with contracts/openapi.yml
// (and, on the monorepo workstation, when contracts/openapi.yml differs from the backend).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { contracts, root, sourceDrift } from "./contracts.mjs";

const problems = [];
const drift = sourceDrift("openapi");
if (drift) problems.push(drift);

const dir = mkdtempSync(join(tmpdir(), "ce-api-"));
const fresh = join(dir, "schema.ts");
try {
  execFileSync(process.execPath, [
    resolve(root, "node_modules/openapi-typescript/bin/cli.js"),
    contracts.openapi.vendored,
    "-o",
    fresh,
  ], { stdio: "pipe" });
  const normalize = (s) => s.replace(/\r\n/g, "\n").replace(/^\/\/ schema-sha256: .*\n/m, "");
  const committed = normalize(readFileSync(resolve(root, "src/infrastructure/api/schema.generated.ts"), "utf8"));
  if (normalize(readFileSync(fresh, "utf8")) !== committed.replace(/^\/\/ GENERATED.*\n/m, "")) {
    problems.push("src/infrastructure/api/schema.generated.ts is out of date; run npm run api:generate");
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("api: generated client types match contracts/openapi.yml");
