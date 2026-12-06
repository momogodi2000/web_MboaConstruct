// ESLint flat config. Layer rules (WEB_CLEAN_ARCHITECTURE.md §1) are enforced by
// eslint-plugin-boundaries; a forbidden import fails `npm run lint` and therefore the gate.
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import boundaries from "eslint-plugin-boundaries";

const FRAMEWORK = ["react", "react-dom", "react/*", "next", "next/*", "next-intl", "next-intl/*", "@tanstack/*", "zustand", "zustand/*", "openapi-fetch", "react-hook-form", "three", "three/*"];

export const layerElements = [
  { type: "domain", pattern: "src/domain/**" },
  { type: "application", pattern: "src/application/**" },
  { type: "infrastructure", pattern: "src/infrastructure/**" },
  { type: "presentation", pattern: "src/presentation/**" },
  { type: "di", pattern: "src/di/**" },
  { type: "shared", pattern: "src/shared/**" },
  { type: "app", pattern: ["src/app/**", "src/proxy.ts"] },
];

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
    "src/infrastructure/api/schema.generated.ts",
    "public/sw.js",
  ]),
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      "boundaries/elements": layerElements.map((e) => ({ ...e, mode: "full" })),
      "boundaries/include": ["src/**/*"],
      "import/resolver": { typescript: { alwaysTryTypes: true, project: "./tsconfig.json" } },
    },
    rules: {
      "boundaries/no-unknown-files": "error",
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          message: "Layer rule: ${file.type} must not import ${dependency.type} (WEB_CLEAN_ARCHITECTURE.md §1)",
          rules: [
            { from: "domain", allow: ["domain"] },
            { from: "application", allow: ["domain", "application"] },
            { from: "infrastructure", allow: ["domain", "application", "infrastructure", "shared"] },
            { from: "presentation", allow: ["domain", "application", "presentation", "shared", "di"] },
            { from: "di", allow: ["domain", "application", "infrastructure", "presentation", "shared", "di"] },
            { from: "shared", allow: ["shared"] },
            { from: "app", allow: ["presentation", "di", "shared", "domain", "app"] },
          ],
        },
      ],
    },
  },
  {
    files: ["src/domain/**/*.ts", "src/application/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: FRAMEWORK, message: "domain and application stay framework-free (WEB_CLEAN_ARCHITECTURE.md §1)." }] },
      ],
      "no-restricted-globals": ["error", { name: "fetch", message: "No HTTP in domain/application; use a port." }],
    },
  },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true }],
    },
  },
  {
    files: ["tests/**/*.{ts,tsx}"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
]);
