import { type WorkspaceRepository } from "@/domain/workspace/ports";
import { type FeatureAccess, type WebMode, type WorkspaceContext } from "@/domain/workspace/types";
import { type ApiClient, call, callLoose } from "../api/client";
import { arr, bool, obj, str, strOrNull } from "./mappers";

/**
 * GET /workspace/context/ has no response schema in the OpenAPI contract (gap G-01); the shape
 * follows apps/subscriptions/application/workspace.py and is read defensively.
 */
export function toWorkspaceContext(raw: Record<string, unknown>): WorkspaceContext {
  const user = obj(raw.user);
  const active = raw.active_organization ? obj(raw.active_organization) : null;
  const sub = raw.subscription ? obj(raw.subscription) : null;
  const features: Record<string, FeatureAccess> = {};
  for (const [featureId, value] of Object.entries(obj(raw.features))) {
    const f = obj(value);
    const mode = str(f.web_mode, "full");
    features[featureId] = {
      featureId,
      module: str(f.module),
      allowed: bool(f.allowed),
      reasonCode: str(f.reason),
      canWrite: bool(f.can_write),
      writeReasonCode: str(f.write_reason, str(f.reason)),
      webMode: (["full", "read", "none"].includes(mode) ? mode : "full") as WebMode,
      surfaces: arr(f.surfaces).map((s) => str(s)),
    };
  }
  return {
    user: {
      id: str(user.id),
      email: str(user.email),
      firstName: str(user.first_name),
      lastName: str(user.last_name),
      preferredLanguage: str(user.preferred_language, "fr"),
      timezone: str(user.timezone, "Africa/Douala"),
      isPlatformAdmin: bool(user.is_platform_admin),
    },
    surface: str(raw.surface, "WEB"),
    memberships: arr(raw.memberships).map((m) => {
      const o = obj(m);
      return {
        organizationId: str(o.organization_id),
        organizationName: str(o.organization_name),
        roleKey: str(o.role_key),
        roleCode: str(o.role_code),
        seatType: str(o.seat_type),
      };
    }),
    activeOrganization: active ? { id: str(active.id), name: str(active.name), roleCode: str(active.role_code) } : null,
    activeProjectId: strOrNull(raw.active_project),
    projects: arr(raw.projects).map((p) => {
      const o = obj(p);
      return { id: str(o.id), name: str(o.name), status: str(o.status) };
    }),
    subscription: sub
      ? {
          status: strOrNull(sub.status),
          planCode: str(sub.plan_code),
          planName: str(sub.plan_name),
          readOnly: bool(sub.read_only),
          currentPeriodEnd: strOrNull(sub.current_period_end),
        }
      : null,
    features,
  };
}

export class HttpWorkspaceRepository implements WorkspaceRepository {
  constructor(private readonly api: ApiClient) {}

  async getContext(params: { organizationId?: string; projectId?: string }): Promise<WorkspaceContext> {
    const raw = await callLoose(
      this.api.GET("/api/v1/workspace/context/", {
        params: { query: { organization: params.organizationId, project: params.projectId } },
      }),
    );
    return toWorkspaceContext(raw);
  }

  async switchOrganization(organizationId: string): Promise<void> {
    await call(this.api.POST("/api/v1/workspace/switch/", { body: { organization: organizationId } }));
  }
}
