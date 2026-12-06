// Copies the backend OpenAPI schema and the design tokens into contracts/.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { contracts } from "./contracts.mjs";

for (const [name, { source, vendored }] of Object.entries(contracts)) {
  if (!existsSync(source)) {
    console.error(`${name}: source not found at ${source}`);
    process.exitCode = 1;
    continue;
  }
  copyFileSync(source, vendored);
  writeFileSync(vendored, readFileSync(vendored, "utf8").replace(/\r\n/g, "\n"));
  console.log(`${name}: copied ${source}`);
}
