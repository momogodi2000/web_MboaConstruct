import { type OrgAdminRepository } from "@/domain/admin/ports";
import {
  type AuditEntry,
  type AuditFilter,
  type OrganizationProfile,
  type OrganizationProfileInput,
  type OrgInvitation,
  type OrgMember,
  type OrgRole,
  type SecurityPolicy,
} from "@/domain/admin/types";
import { type Page, type PageQuery } from "@/domain/shared/page";
import { ifMatch } from "@/domain/shared/versioned";
import { type ApiClient, call } from "../api/client";
import { type components } from "../api/schema.generated";
import { str, strOrNull, toPage } from "./mappers";

type S = components["schemas"];

export const toRole = (r: S["Role"]): OrgRole => ({
  id: r.id,
  key: r.key,
  name: r.name,
  code: str(r.code),
  defaultSeatType: str(r.default_seat_type, "full"),
  isSystem: r.is_system ?? false,
  isDesktopAllowed: r.is_desktop_allowed ?? false,
  isPortalOnly: r.is_portal_only ?? false,
});

export const toMember = (m: S["Membership"]): OrgMember => ({
  id: m.id,
  userId: m.user.id,
  email: m.user.email,
  firstName: m.user.first_name,
  lastName: m.user.last_name,
  roleKey: m.role.key,
  roleName: m.role.name,
  seatType: m.seat_type,
  isBillingOwner: m.is_billing_owner,
  status: m.status,
  createdAt: m.created_at,
  version: m.version,
});

const toProfile = (o: S["Organization"]): OrganizationProfile => ({
  id: o.id,
  name: o.name,
  slug: o.slug,
  legalName: str(o.legal_name),
  country: str(o.country),
  currency: str(o.currency),
  address: str(o.address),
  phone: str(o.phone),
  email: str(o.email),
  niu: str(o.niu),
  rccm: str(o.rccm),
  isActive: o.is_active,
});

const toPolicy = (p: S["OrganizationSecurityPolicy"]): SecurityPolicy => ({
  enforceTwoFactor: p.enforce_two_factor ?? false,
  sessionTtlHours: p.session_ttl_hours ?? 12,
  minPasswordLength: p.min_password_length ?? 10,
  requireComplexPassword: p.require_complex_password ?? true,
  updatedAt: strOrNull(p.updated_at),
});

export const toAudit = (a: S["AuditLog"]): AuditEntry => ({
  id: a.id,
  action: a.action,
  actorEmail: a.actor_email,
  organizationName: a.organization_name,
  objectType: a.object_type,
  objectId: a.object_id,
  sourceIp: a.source_ip ?? null,
  createdAt: a.created_at,
});

export class HttpOrgAdminRepository implements OrgAdminRepository {
  constructor(private readonly api: ApiClient) {}

  async profile(orgId: string) {
    return toProfile(await call(this.api.GET("/api/v1/organizations/{id}/", { params: { path: { id: orgId } } })));
  }

  async updateProfile(orgId: string, input: Partial<OrganizationProfileInput>) {
    const body: S["PatchedOrganizationRequest"] = {
      name: input.name,
      legal_name: input.legalName,
      country: input.country,
      currency: input.currency,
      address: input.address,
      phone: input.phone,
      email: input.email,
      niu: input.niu,
      rccm: input.rccm,
    };
    return toProfile(await call(this.api.PATCH("/api/v1/organizations/{id}/", { params: { path: { id: orgId } }, body })));
  }

  async members(orgId: string, query: PageQuery): Promise<Page<OrgMember>> {
    const raw = await call(
      this.api.GET("/api/v1/organizations/{organization_id}/members/", {
        params: { path: { organization_id: orgId }, query: { page: query.page, page_size: query.pageSize, search: query.search } },
      }),
    );
    return toPage(raw, toMember);
  }

  async changeRole(orgId: string, member: OrgMember, roleKey: string) {
    // Contract gap: the PATCH request body is not described in openapi.yml; the backend
    // MembershipRoleUpdateSerializer expects {"role": <role key>}. If-Match carries the version.
    const m = await call(
      this.api.PATCH("/api/v1/organizations/{organization_id}/members/{membership_id}/", {
        params: { path: { organization_id: orgId, membership_id: member.id } },
        body: { role: roleKey } as never,
        headers: { "If-Match": ifMatch(member) },
      }),
    );
    return toMember(m);
  }

  async removeMember(orgId: string, memberId: string) {
    await call(this.api.DELETE("/api/v1/organizations/{organization_id}/members/{membership_id}/", { params: { path: { organization_id: orgId, membership_id: memberId } } }));
  }

  async invitations(orgId: string, query: PageQuery): Promise<Page<OrgInvitation>> {
    const raw = await call(
      this.api.GET("/api/v1/organizations/{organization_id}/invitations/", {
        params: { path: { organization_id: orgId }, query: { page: query.page, page_size: query.pageSize } },
      }),
    );
    return toPage(raw, (i) => ({
      id: i.id,
      email: i.email,
      roleKey: i.role.key,
      roleName: i.role.name,
      status: i.status,
      expiresAt: i.expires_at,
      createdAt: i.created_at,
    }));
  }

  async invite(orgId: string, email: string, roleKey: string) {
    await call(this.api.POST("/api/v1/organizations/{organization_id}/invitations/", { params: { path: { organization_id: orgId } }, body: { email, role: roleKey } }));
  }

  async revokeInvitation(orgId: string, invitationId: string) {
    await call(
      this.api.POST("/api/v1/organizations/{organization_id}/invitations/{invitation_id}/revoke/", {
        params: { path: { organization_id: orgId, invitation_id: invitationId } },
      }),
    );
  }

  async roles(orgId: string) {
    const raw = await call(this.api.GET("/api/v1/organizations/{organization_id}/roles/", { params: { path: { organization_id: orgId } } }));
    return (Array.isArray(raw) ? raw : []).map(toRole);
  }

  async createRole(orgId: string, key: string, name: string, seatType: string) {
    const r = await call(
      this.api.POST("/api/v1/organizations/{organization_id}/roles/", {
        params: { path: { organization_id: orgId } },
        body: { key, name, default_seat_type: seatType as S["SeatTypeEnum"] },
      }),
    );
    return toRole(r);
  }

  async deleteRole(orgId: string, roleId: string) {
    await call(this.api.DELETE("/api/v1/organizations/{organization_id}/roles/{role_id}/", { params: { path: { organization_id: orgId, role_id: roleId } } }));
  }

  async securityPolicy(orgId: string) {
    return toPolicy(await call(this.api.GET("/api/v1/organizations/{organization_id}/security-policy/", { params: { path: { organization_id: orgId } } })));
  }

  async updateSecurityPolicy(orgId: string, p: Omit<SecurityPolicy, "updatedAt">) {
    const r = await call(
      this.api.PATCH("/api/v1/organizations/{organization_id}/security-policy/", {
        params: { path: { organization_id: orgId } },
        body: {
          enforce_two_factor: p.enforceTwoFactor,
          session_ttl_hours: p.sessionTtlHours,
          min_password_length: p.minPasswordLength,
          require_complex_password: p.requireComplexPassword,
        },
      }),
    );
    return toPolicy(r);
  }

  async audit(filter: AuditFilter, query: PageQuery): Promise<Page<AuditEntry>> {
    const raw = await call(
      this.api.GET("/api/v1/audit/", {
        params: {
          query: {
            page: query.page,
            page_size: query.pageSize,
            action: filter.action,
            actor: filter.actor,
            object_type: filter.objectType,
            date_from: filter.dateFrom,
            date_to: filter.dateTo,
            organization: filter.organization,
          },
        },
      }),
    );
    return toPage(raw, toAudit);
  }
}
