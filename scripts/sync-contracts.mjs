// Copies the backend OpenAPI schema (from the backend's develop branch, through git) and the
// design tokens into contracts/.
import { writeFileSync } from "node:fs";
import { backendContractRef, contracts, normalize, readSource } from "./contracts.mjs";

for (const [name, { source, vendored }] of Object.entries(contracts)) {
  const text = readSource(name);
  if (text === null) {
    console.error(`${name}: source not found at ${source}`);
    process.exitCode = 1;
    continue;
  }
  writeFileSync(vendored, normalize(text));
  console.log(`${name}: copied ${name === "openapi" ? `backend ${backendContractRef()}` : source}`);
}
