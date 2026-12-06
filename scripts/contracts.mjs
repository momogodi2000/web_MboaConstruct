// Shared paths for the vendored contracts (API schema and design tokens).
// The web repository is standalone, so CI only sees the vendored copies in contracts/.
// On the monorepo workstation the sources next to web/ are compared with the copies.
//
// The API schema is read from the backend's integration branch through git, never from the
// backend working tree: the backend agent may have an unmerged feature branch checked out.
// The newer of `develop` and `origin/develop` wins (override with BACKEND_CONTRACT_REF).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const backendRepo = resolve(root, "../backend");
const OPENAPI_PATH = "docs/api/openapi.yml";

const git = (...args) => execFileSync("git", ["-C", backendRepo, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
const tryGit = (...args) => {
  try {
    return git(...args);
  } catch {
    return null;
  }
};

/** The backend ref the contract comes from: develop or origin/develop, whichever is newer. */
export function backendContractRef() {
  if (process.env.BACKEND_CONTRACT_REF) return process.env.BACKEND_CONTRACT_REF;
  if (!existsSync(resolve(backendRepo, ".git"))) return null;
  const candidates = ["develop", "origin/develop"].filter((r) => tryGit("rev-parse", "--verify", "--quiet", `${r}^{commit}`));
  if (!candidates.length) return null;
  if (candidates.length === 1) return candidates[0];
  const [local, remote] = candidates;
  // A ref that already contains the other one is the newer one; otherwise the latest commit date.
  if (tryGit("merge-base", "--is-ancestor", remote, local) !== null) return local;
  if (tryGit("merge-base", "--is-ancestor", local, remote) !== null) return remote;
  const date = (r) => Number(tryGit("log", "-1", "--format=%ct", r) ?? 0);
  return date(local) >= date(remote) ? local : remote;
}

/** Reads one contract's source text, or null when the source is not available on this machine. */
export function readSource(name) {
  if (name === "openapi") {
    const ref = backendContractRef();
    if (!ref) return null;
    return tryGit("show", `${ref}:${OPENAPI_PATH}`);
  }
  const { source } = contracts[name];
  return existsSync(source) ? readFileSync(source, "utf8") : null;
}

export const contracts = {
  openapi: {
    vendored: resolve(root, "contracts/openapi.yml"),
    source: `${backendRepo}/${OPENAPI_PATH} (git: develop or origin/develop)`,
  },
  tokens: {
    vendored: resolve(root, "contracts/tokens.json"),
    source: resolve(root, "../documentation/docs/design/tokens.json"),
  },
};

export const normalize = (text) => text.replace(/\r\n/g, "\n");

/** Returns an error message when the monorepo source differs from the vendored copy. */
export function sourceDrift(name) {
  const { vendored } = contracts[name];
  const text = readSource(name);
  if (text === null) return null;
  if (!existsSync(vendored)) return `${name}: contracts copy missing; run npm run contracts:sync`;
  const same = normalize(text) === normalize(readFileSync(vendored, "utf8"));
  const where = name === "openapi" ? `backend ${backendContractRef()}:${OPENAPI_PATH}` : contracts[name].source;
  return same ? null : `${name}: ${where} changed; run npm run contracts:sync and regenerate`;
}
