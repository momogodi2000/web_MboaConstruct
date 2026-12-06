import { type ServiceHealth } from "../catalog/types";

export type ComponentState = "operational" | "degraded" | "unavailable";

export interface PublicComponent {
  /** Public component id (translated name), never an internal check name. */
  readonly id: "web" | "api";
  readonly state: ComponentState;
}

/**
 * Maps the readiness probe to public components. Only what is actually measured is shown:
 * the web platform (this page rendered) and the online services behind the API. Internal check
 * names and their individual results stay private.
 */
export function publicStatus(health: ServiceHealth | null): PublicComponent[] {
  let api: ComponentState = "unavailable";
  if (health) {
    const ready = health.status === "ok" || health.status === "ready";
    const allUp = Object.values(health.checks).every(Boolean);
    api = ready && allUp ? "operational" : "degraded";
  }
  return [
    { id: "web", state: "operational" },
    { id: "api", state: api },
  ];
}
