import { type Versioned } from "../shared/versioned";

/** Organization administration (WE §6.2, M8). Web-only, reserved to the AO role. */

export type SeatType = "full" | "light" | "guest";

export interface OrgMember extends Versioned {
  readonly id: string;
  readonly userId: string;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly roleKey: string;
  readonly roleName: string;
  readonly seatType: SeatType;
  readonly isBillingOwner: boolean;
  readonly status: "active" | "suspended";
  readonly createdAt: string;
}

export interface OrgRole {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly code: string;
  readonly defaultSeatType: string;
  readonly isSystem: boolean;
  readonly isDesktopAllowed: boolean;
  readonly isPortalOnly: boolean;
}

export interface OrgInvitation {
  readonly id: string;
  readonly email: string;
  readonly roleKey: string;
  readonly roleName: string;
  readonly status: "pending" | "accepted" | "expired" | "revoked" | "declined";
  readonly expiresAt: string;
  readonly createdAt: string;
}

export interface SecurityPolicy {
  readonly enforceTwoFactor: boolean;
  readonly sessionTtlHours: number;
  readonly minPasswordLength: number;
  readonly requireComplexPassword: boolean;
  readonly updatedAt: string | null;
}

export interface OrganizationProfile {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly legalName: string;
  readonly country: string;
  readonly currency: string;
  readonly address: string;
  readonly phone: string;
  readonly email: string;
  readonly niu: string;
  readonly rccm: string;
  readonly isActive: boolean;
}

export type OrganizationProfileInput = Omit<OrganizationProfile, "id" | "slug" | "isActive">;

export interface AuditEntry {
  readonly id: string;
  readonly action: string;
  readonly actorEmail: string;
  readonly organizationName: string;
  readonly objectType: string;
  readonly objectId: string;
  readonly sourceIp: string | null;
  readonly createdAt: string;
}

export interface AuditFilter {
  readonly action?: string;
  readonly actor?: string;
  readonly objectType?: string;
  readonly dateFrom?: string;
  readonly dateTo?: string;
  readonly organization?: string;
}
