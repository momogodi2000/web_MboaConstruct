import { type DenialReason } from "../shared/denial";
import { denialFromCode } from "../shared/denial";
import { type WorkspaceContext } from "./types";

/** Workspace modules (WE §7). M1 lives in the account area and M8 in the admin portals. */
export const WORKSPACE_MODULES = [
  { code: "M3", slug: "projects" },
  { code: "M4", slug: "field" },
  { code: "M5", slug: "documents" },
  { code: "M6", slug: "finance" },
  { code: "M7", slug: "communication" },
  { code: "M2", slug: "estimating" },
  { code: "M11", slug: "procurement" },
  { code: "M12", slug: "hr" },
  { code: "M13", slug: "compliance" },
  { code: "M9", slug: "insights" },
  { code: "M10", slug: "bim" },
  { code: "M14", slug: "reporting" },
] as const;

export type ModuleCode = (typeof WORKSPACE_MODULES)[number]["code"];
export type ModuleSlug = (typeof WORKSPACE_MODULES)[number]["slug"];

export type ModuleState = "open" | "locked" | "hidden";

export interface ModuleEntry {
  readonly code: ModuleCode;
  readonly slug: ModuleSlug;
  readonly state: ModuleState;
  /** Why the module is locked (shown, never a paywall for desktop-exclusive). */
  readonly denial: DenialReason | null;
  readonly allowedFeatures: readonly string[];
}

/** Locked reasons worth showing: the user could gain access (plan) or use the desktop app. */
const SHOWN_WHEN_LOCKED: readonly DenialReason[] = ["plan", "desktop_exclusive", "unavailable", "suspended", "quota"];

/** Precedence when a module's features are denied for different reasons. */
const PRECEDENCE: readonly DenialReason[] = ["desktop_exclusive", "unavailable", "suspended", "quota", "plan", "permission"];

/**
 * Builds the sidebar from the effective feature map: a module is open when at least one of its
 * features is readable; locked (with the most useful reason) when its features exist for this
 * role but are denied for plan, desktop or availability reasons; hidden when the role has no
 * business with it.
 */
export function moduleNavigation(ctx: WorkspaceContext): ModuleEntry[] {
  const byModule = new Map<string, { allowed: string[]; reasons: Set<DenialReason> }>();
  for (const f of Object.values(ctx.features)) {
    const bucket = byModule.get(f.module) ?? { allowed: [], reasons: new Set<DenialReason>() };
    if (f.allowed) bucket.allowed.push(f.featureId);
    else bucket.reasons.add(denialFromCode(f.reasonCode) ?? "permission");
    byModule.set(f.module, bucket);
  }
  return WORKSPACE_MODULES.map(({ code, slug }) => {
    const bucket = byModule.get(code);
    if (!bucket) return { code, slug, state: "hidden" as const, denial: null, allowedFeatures: [] };
    if (bucket.allowed.length > 0) {
      return { code, slug, state: "open" as const, denial: null, allowedFeatures: bucket.allowed };
    }
    const denial = PRECEDENCE.find((r) => bucket.reasons.has(r)) ?? "permission";
    const state: ModuleState = SHOWN_WHEN_LOCKED.includes(denial) ? "locked" : "hidden";
    return { code, slug, state, denial, allowedFeatures: [] };
  });
}

export const moduleBySlug = (slug: string) => WORKSPACE_MODULES.find((m) => m.slug === slug) ?? null;
