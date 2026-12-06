/** Same layer rules as eslint-plugin-boundaries, checked a second way in CI (WEB_CLEAN_ARCHITECTURE.md §1). */
const layer = (name) => `^src/${name}/`;
const forbid = (from, to, comment) => ({
  name: `${from}-not-to-${to}`,
  comment,
  severity: "error",
  from: { path: layer(from) },
  to: { path: layer(to) },
});

module.exports = {
  forbidden: [
    ...["application", "infrastructure", "presentation", "di", "app", "shared"].map((to) =>
      forbid("domain", to, "domain imports nothing outside domain"),
    ),
    ...["infrastructure", "presentation", "di", "app", "shared"].map((to) =>
      forbid("application", to, "application imports only domain"),
    ),
    ...["presentation", "app", "di"].map((to) => forbid("infrastructure", to, "infrastructure never imports presentation or app")),
    ...["infrastructure", "app"].map((to) => forbid("presentation", to, "presentation reaches infrastructure only through di")),
    ...["domain", "application", "infrastructure", "presentation", "di", "app"].map((to) =>
      forbid("shared", to, "shared is dependency-free"),
    ),
    forbid("app", "infrastructure", "routes reach infrastructure only through di"),
    forbid("app", "application", "routes call use cases through presentation hooks or di"),
    {
      name: "domain-application-framework-free",
      severity: "error",
      from: { path: "^src/(domain|application)/" },
      to: { path: "node_modules/(react|react-dom|next|next-intl|@tanstack|zustand|openapi-fetch|react-hook-form|three)/" },
    },
    { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    exclude: { path: "schema\.generated\.ts$" },
  },
};
