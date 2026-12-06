import { type FeatureAccess, type WorkspaceContext } from "@/domain/workspace/types";

export function feature(featureId: string, module: string, over: Partial<FeatureAccess> = {}): FeatureAccess {
  return { featureId, module, allowed: true, reasonCode: "ALLOWED", canWrite: true, writeReasonCode: "ALLOWED", webMode: "full", surfaces: ["WEB_WORKSPACE"], ...over };
}

export function makeContext(over: Partial<WorkspaceContext> = {}, role = "CP"): WorkspaceContext {
  const features: Record<string, FeatureAccess> = {
    "M3-01": feature("M3-01", "M3"),
    "M3-05": feature("M3-05", "M3", { canWrite: false, writeReasonCode: "DESKTOP_EXCLUSIVE", webMode: "read" }),
    "M2-01": feature("M2-01", "M2", { allowed: false, reasonCode: "DESKTOP_EXCLUSIVE", canWrite: false, writeReasonCode: "DESKTOP_EXCLUSIVE", webMode: "none" }),
    "M9-01": feature("M9-01", "M9", { allowed: false, reasonCode: "PLAN_UPGRADE_REQUIRED", canWrite: false, writeReasonCode: "PLAN_UPGRADE_REQUIRED" }),
    "M12-01": feature("M12-01", "M12", { allowed: false, reasonCode: "ROLE_DENIED", canWrite: false, writeReasonCode: "ROLE_DENIED" }),
    "M7-09": feature("M7-09", "M7", { allowed: false, reasonCode: "FEATURE_UNAVAILABLE", canWrite: false, writeReasonCode: "FEATURE_UNAVAILABLE" }),
  };
  return {
    user: { id: "u1", email: "cp@demo.cm", firstName: "Chantal", lastName: "Mbarga", preferredLanguage: "fr", timezone: "Africa/Douala", isPlatformAdmin: false },
    surface: "WEB",
    memberships: [
      { organizationId: "org-1", organizationName: "BTP Sawa", roleKey: role, roleCode: role, seatType: "FULL" },
      { organizationId: "org-2", organizationName: "Wouri", roleKey: "CLI", roleCode: "CLI", seatType: "GUEST" },
    ],
    activeOrganization: { id: "org-1", name: "BTP Sawa", roleCode: role },
    activeProjectId: null,
    projects: [{ id: "p1", name: "Immeuble R+4", status: "IN_PROGRESS" }],
    subscription: { status: "ACTIVE", planCode: "PLAN_PROFESSIONNEL", planName: "Professionnel", readOnly: false, currentPeriodEnd: "2027-01-31T23:59:59Z" },
    features,
    ...over,
  };
}

/** Unsigned JWT-shaped token for session tests. */
export function token(claims: Record<string, unknown>): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64(claims)}.sig`;
}

/** A fetch double answering from a table of `METHOD path` → [status, body]. */
export function fakeFetch(table: Record<string, [number, unknown] | ((req: Request) => [number, unknown] | Promise<[number, unknown]>)>) {
  const calls: Request[] = [];
  const impl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    calls.push(req.clone());
    const url = new URL(req.url);
    const entry = table[`${req.method} ${url.pathname}`];
    if (!entry) return new Response(JSON.stringify({ errors: [{ code: "NOT_FOUND", message: `no fake for ${req.method} ${url.pathname}`, field: null }] }), { status: 404, headers: { "content-type": "application/json" } });
    const [status, body] = typeof entry === "function" ? await entry(req) : entry;
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
  return { impl: impl as typeof fetch, calls };
}
