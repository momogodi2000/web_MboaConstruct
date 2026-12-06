export interface User {
  readonly id: string;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly emailVerified: boolean;
  readonly preferredLanguage: "fr" | "en";
  readonly timezone: string;
  readonly mfaEnabled: boolean;
  readonly mfaMethod: string;
  readonly platformRole: string | null;
  readonly eulaAccepted: boolean;
  readonly dateJoined: string;
}

export const displayName = (u: Pick<User, "firstName" | "lastName" | "email">): string =>
  [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || u.email;

/** Result of the first sign-in step. */
export type LoginOutcome =
  | { readonly kind: "signed_in"; readonly user: User }
  | { readonly kind: "mfa_required"; readonly challenge: string; readonly method: string };

export interface LoginSession {
  readonly id: string;
  readonly deviceLabel: string;
  readonly ipAddress: string | null;
  readonly createdAt: string;
  readonly lastSeenAt: string;
  readonly isActive: boolean;
}

export interface MfaStatus {
  readonly enabled: boolean;
  readonly method: string;
  readonly recoveryCodesRemaining: number;
}

export interface TotpSetup {
  readonly secret: string;
  readonly otpauthUri: string;
}

export interface ActivityEntry {
  readonly id: string;
  readonly action: string;
  readonly objectType: string;
  readonly organizationId: string | null;
  readonly createdAt: string;
}

export interface LegalAcceptance {
  readonly id: string;
  readonly version: string;
  readonly language: string;
  readonly surface: string;
  readonly acceptedAt: string;
}

export interface AccountInvitation {
  readonly id: string;
  readonly organizationName: string;
  readonly roleName: string;
  readonly roleKey: string;
  readonly expiresAt: string;
  readonly createdAt: string;
}

export interface DeletionRequest {
  readonly id: string;
  readonly status: "pending" | "completed" | "rejected" | "cancelled";
  readonly reason: string;
  readonly requestedAt: string;
  readonly resolvedAt: string | null;
  readonly resolutionNote: string;
}

export interface NotificationPreferences {
  readonly emailProjectUpdates: boolean;
  readonly emailTaskAssigned: boolean;
  readonly emailReportSubmitted: boolean;
  readonly emailInvoiceUpdates: boolean;
  readonly emailMentions: boolean;
  readonly emailDigestFrequency: "none" | "daily" | "weekly";
  readonly browserPushEnabled: boolean;
  readonly whatsappEnabled: boolean;
  readonly smsEnabled: boolean;
  readonly phoneE164: string;
}

export interface ProfileUpdate {
  readonly firstName?: string;
  readonly lastName?: string;
  readonly preferredLanguage?: "fr" | "en";
  readonly timezone?: string;
}

export interface Registration {
  readonly email: string;
  readonly password: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly preferredLanguage: "fr" | "en";
  readonly timezone: string;
}
