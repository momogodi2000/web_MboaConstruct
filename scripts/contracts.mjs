// Shared paths for the vendored contracts (API schema and design tokens).
// The web repository is standalone, so CI only sees the vendored copies in contracts/.
// On the monorepo workstation the sources next to web/ are compared with the copies.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const contracts = {
  openapi: {
    vendored: resolve(root, "contracts/openapi.yml"),
    source: resolve(root, "../backend/docs/api/openapi.yml"),
  },
  tokens: {
    vendored: resolve(root, "contracts/tokens.json"),
    source: resolve(root, "../documentation/docs/design/tokens.json"),
  },
};

const normalize = (text) => text.replace(/\r\n/g, "\n");

/** Returns an error message when the monorepo source differs from the vendored copy. */
export function sourceDrift(name) {
  const { vendored, source } = contracts[name];
  if (!existsSync(source)) return null;
  if (!existsSync(vendored)) return `${name}: contracts copy missing; run npm run contracts:sync`;
  const same = normalize(readFileSync(source, "utf8")) === normalize(readFileSync(vendored, "utf8"));
  return same ? null : `${name}: ${source} changed; run npm run contracts:sync and regenerate`;
}
