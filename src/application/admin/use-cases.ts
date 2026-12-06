import { type OrgAdminRepository } from "@/domain/admin/ports";
import { validateCustomRole, validateInvitation, validateSecurityPolicy } from "@/domain/admin/rules";
import { type AuditFilter, type OrganizationProfileInput, type OrgMember, type SecurityPolicy } from "@/domain/admin/types";
import { invalid } from "@/domain/shared/errors";

const PAGE = 20;

export function orgAdminUseCases(repo: OrgAdminRepository) {
  return {
    profile: (orgId: string) => repo.profile(orgId),
    async updateProfile(orgId: string, input: Partial<OrganizationProfileInput>) {
      if (input.name !== undefined && !input.name.trim()) invalid([{ field: "name", code: "REQUIRED", message: "required" }]);
      return repo.updateProfile(orgId, input);
    },
    members: (orgId: string, page: number, search = "") => repo.members(orgId, { page, pageSize: PAGE, search: search || undefined }),
    changeRole: (orgId: string, member: OrgMember, roleKey: string) => repo.changeRole(orgId, member, roleKey),
    removeMember: (orgId: string, memberId: string) => repo.removeMember(orgId, memberId),
    invitations: (orgId: string, page: number) => repo.invitations(orgId, { page, pageSize: PAGE }),
    async invite(orgId: string, email: string, roleKey: string) {
      const errors = validateInvitation(email, roleKey);
      if (errors.length) invalid(errors);
      return repo.invite(orgId, email.trim().toLowerCase(), roleKey);
    },
    revokeInvitation: (orgId: string, id: string) => repo.revokeInvitation(orgId, id),
    roles: (orgId: string) => repo.roles(orgId),
    async createRole(orgId: string, key: string, name: string, seatType: string) {
      const errors = validateCustomRole(key, name);
      if (errors.length) invalid(errors);
      return repo.createRole(orgId, key, name.trim(), seatType);
    },
    deleteRole: (orgId: string, roleId: string) => repo.deleteRole(orgId, roleId),
    securityPolicy: (orgId: string) => repo.securityPolicy(orgId),
    async updateSecurityPolicy(orgId: string, policy: Omit<SecurityPolicy, "updatedAt">) {
      const errors = validateSecurityPolicy(policy);
      if (errors.length) invalid(errors);
      return repo.updateSecurityPolicy(orgId, policy);
    },
    audit: (filter: AuditFilter, page: number) => repo.audit(clean(filter), { page, pageSize: PAGE }),
  };
}

/** Drops empty filters so the query string only carries what the user chose. */
function clean(filter: AuditFilter): AuditFilter {
  return Object.fromEntries(Object.entries(filter).filter(([, v]) => typeof v === "string" && v.trim() !== "")) as AuditFilter;
}

export type OrgAdminUseCases = ReturnType<typeof orgAdminUseCases>;
