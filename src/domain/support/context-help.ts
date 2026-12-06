/**
 * Contextual help (Wave 5): the help-centre articles that match the screen the user is on.
 * Only the kind of screen is used, never an identifier or anything typed on it.
 */
export type HelpTopic =
  | "dashboard"
  | "projects"
  | "planning"
  | "documents"
  | "finance"
  | "payments"
  | "procurement"
  | "site"
  | "reports"
  | "imports"
  | "sync"
  | "billing"
  | "members"
  | "account"
  | "support";

export interface ContextHelp {
  readonly topic: HelpTopic;
  /** Help-centre category slug, when the topic has one; otherwise a search. */
  readonly category?: string;
  readonly search?: string;
}

const RULES: readonly [RegExp, ContextHelp][] = [
  [/^\/workspace\/[^/]+\/?$/, { topic: "dashboard", category: "getting-started" }],
  [/^\/workspace\/[^/]+\/(projects|portal\/approvals)(\/|$)/, { topic: "projects", category: "tutorials" }],
  [/^\/workspace\/[^/]+\/(operations\/tasks|calendar|planning)(\/|$)/, { topic: "planning", search: "planning" }],
  [/^\/workspace\/[^/]+\/(documents|portal\/documents|operations\/circuits)(\/|$)/, { topic: "documents", search: "documents" }],
  [/^\/workspace\/[^/]+\/(portal\/(invoices|payments))(\/|$)/, { topic: "payments", category: "payments" }],
  [/^\/workspace\/[^/]+\/(finance|operations\/finance|operations\/contracts)(\/|$)/, { topic: "finance", category: "payments" }],
  [/^\/workspace\/[^/]+\/(procurement|portal\/supplier)(\/|$)/, { topic: "procurement", search: "fournisseur" }],
  [/^\/workspace\/[^/]+\/(operations\/(site|quality|equipment)|portal\/defects)(\/|$)/, { topic: "site", search: "chantier" }],
  [/^\/workspace\/[^/]+\/(reports|insights)(\/|$)/, { topic: "reports", search: "rapport" }],
  [/^\/workspace\/[^/]+\/imports(\/|$)/, { topic: "imports", search: "import" }],
  [/^\/workspace\/[^/]+\/(sync|offline)(\/|$)/, { topic: "sync", category: "sync" }],
  [/^\/admin\/[^/]+\/(billing|devices)(\/|$)/, { topic: "billing", category: "payments" }],
  [/^\/admin\/[^/]+\/(members|invitations|roles)(\/|$)/, { topic: "members", category: "getting-started" }],
  [/^\/account\/support(\/|$)/, { topic: "support", category: "faq" }],
  [/^\/account(\/|$)/, { topic: "account", category: "authentication" }],
];

/** Pathname without the locale prefix, as next-intl's `usePathname` returns it. */
export function contextHelp(pathname: string): ContextHelp | null {
  const path = pathname.split(/[?#]/)[0] ?? "";
  for (const [re, help] of RULES) if (re.test(path)) return help;
  return null;
}
