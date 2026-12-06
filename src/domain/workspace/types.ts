/** Role codes of Master Prompt v5 §8.1 (AO and SA are web-only roles). */
export type RoleCode = "SA" | "AO" | "CP" | "ING" | "FIN" | "DOC" | "TEC" | "CLI" | "FOU" | "STR";
export const ROLE_CODES: readonly RoleCode[] = ["SA", "AO", "CP", "ING", "FIN", "DOC", "TEC", "CLI", "FOU", "STR"];
export const EXTERNAL_GUEST_ROLES: readonly RoleCode[] = ["CLI", "FOU", "STR"];

export type WebMode = "full" | "read" | "none";

/** One entry of the effective feature map from GET /workspace/context/ (display only). */
export interface FeatureAccess {
  readonly featureId: string;
  readonly module: string;
  readonly allowed: boolean;
  readonly reasonCode: string;
  readonly canWrite: boolean;
  readonly writeReasonCode: string;
  readonly webMode: WebMode;
  readonly surfaces: readonly string[];
}

export interface Membership {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly roleKey: string;
  readonly roleCode: string;
  readonly seatType: string;
}

export interface ProjectRef {
  readonly id: string;
  readonly name: string;
  readonly status: string;
}

export interface SubscriptionSummary {
  readonly status: string | null;
  readonly planCode: string;
  readonly planName: string;
  readonly readOnly: boolean;
  readonly currentPeriodEnd: string | null;
}

export interface ContextUser {
  readonly id: string;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly preferredLanguage: string;
  readonly timezone: string;
  readonly isPlatformAdmin: boolean;
}

export interface WorkspaceContext {
  readonly user: ContextUser;
  readonly surface: string;
  readonly memberships: readonly Membership[];
  readonly activeOrganization: { readonly id: string; readonly name: string; readonly roleCode: string } | null;
  readonly activeProjectId: string | null;
  readonly projects: readonly ProjectRef[];
  readonly subscription: SubscriptionSummary | null;
  readonly features: Readonly<Record<string, FeatureAccess>>;
}
