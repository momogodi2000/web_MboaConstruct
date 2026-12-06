import { ESLint } from "eslint";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Meta-test of the layer rules (WEB_CLEAN_ARCHITECTURE.md §1): forbidden imports must fail
 * the lint gate. Lints virtual files placed in each layer.
 */
const eslint = new ESLint({ cwd: resolve(__dirname, "../..") });

async function errorsFor(file: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: resolve(__dirname, "../..", file) });
  return (result?.messages ?? []).filter((m) => m.severity === 2).map((m) => m.ruleId ?? "");
}

describe("architecture boundaries", { timeout: 120_000 }, () => {
  it("domain may not import infrastructure, presentation or frameworks", async () => {
    expect(await errorsFor("src/domain/__probe.ts", 'import { call } from "@/infrastructure/api/client";\nexport const x = call;\n')).toContain("boundaries/element-types");
    expect(await errorsFor("src/domain/__probe.ts", 'import { useState } from "react";\nexport const x = useState;\n')).toContain("no-restricted-imports");
    expect(await errorsFor("src/domain/__probe.ts", "export const x = () => fetch('/x');\n")).toContain("no-restricted-globals");
  });

  it("application may not import infrastructure; presentation may not import infrastructure", async () => {
    expect(await errorsFor("src/application/__probe.ts", 'import { call } from "@/infrastructure/api/client";\nexport const x = call;\n')).toContain("boundaries/element-types");
    expect(await errorsFor("src/presentation/__probe.ts", 'import { call } from "@/infrastructure/api/client";\nexport const x = call;\n')).toContain("boundaries/element-types");
    expect(await errorsFor("src/app/__probe.ts", 'import { call } from "@/infrastructure/api/client";\nexport const x = call;\n')).toContain("boundaries/element-types");
  });

  it("allowed directions pass", async () => {
    expect(await errorsFor("src/application/__probe.ts", 'import { DomainError } from "@/domain/shared/errors";\nexport const x = DomainError;\n')).toEqual([]);
    expect(await errorsFor("src/presentation/__probe.ts", 'import { featureDecision } from "@/domain/workspace/access";\nexport const x = featureDecision;\n')).toEqual([]);
  });
});
