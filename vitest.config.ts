import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": resolve(__dirname, "src") } },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["tests/unit/setup.ts"],
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    css: false,
    // jsdom + v8 coverage on Windows runners is slow, and the workstation is shared with the
    // backend and desktop gates: user-event flows need far more than 5 s under that load.
    testTimeout: 90_000,
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "json-summary", "lcov"],
      include: ["src/domain/**", "src/application/**", "src/infrastructure/**", "src/presentation/**", "src/shared/**"],
      exclude: [
        "src/infrastructure/api/schema.generated.ts",
        "src/shared/config/tokens.generated.ts",
        "src/presentation/i18n/request.ts",
        "**/*.css",
        "**/*.d.ts",
      ],
      // WEB_CLEAN_ARCHITECTURE.md §5: >= 70 % on critical contexts. Domain and application
      // (access decisions, denial mapping, session rules) must stay above 90 %.
      thresholds: {
        lines: 70,
        "src/domain/**": { lines: 90 },
        "src/application/**": { lines: 90 },
      },
    },
  },
});
