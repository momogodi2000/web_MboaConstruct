import { type Page, type PageQuery } from "../shared/page";
import {
  type AuditEntry,
  type AuditFilter,
  type OrganizationProfile,
  type OrganizationProfileInput,
  type OrgInvitation,
  type OrgMember,
  type OrgRole,
  type SecurityPolicy,
} from "./types";

export interface OrgAdminRepository {
  profile(orgId: string): Promise<OrganizationProfile>;
  updateProfile(orgId: string, input: Partial<OrganizationProfileInput>): Promise<OrganizationProfile>;
  members(orgId: string, query: PageQuery): Promise<Page<OrgMember>>;
  /** Role assignment is a critical record: sent with If-Match, 409 on a stale version. */
  changeRole(orgId: string, member: OrgMember, roleKey: string): Promise<OrgMember>;
  removeMember(orgId: string, memberId: string): Promise<void>;
  invitations(orgId: string, query: PageQuery): Promise<Page<OrgInvitation>>;
  invite(orgId: string, email: string, roleKey: string): Promise<void>;
  revokeInvitation(orgId: string, invitationId: string): Promise<void>;
  roles(orgId: string): Promise<OrgRole[]>;
  createRole(orgId: string, key: string, name: string, seatType: string): Promise<OrgRole>;
  deleteRole(orgId: string, roleId: string): Promise<void>;
  securityPolicy(orgId: string): Promise<SecurityPolicy>;
  updateSecurityPolicy(orgId: string, policy: Omit<SecurityPolicy, "updatedAt">): Promise<SecurityPolicy>;
  audit(filter: AuditFilter, query: PageQuery): Promise<Page<AuditEntry>>;
}
