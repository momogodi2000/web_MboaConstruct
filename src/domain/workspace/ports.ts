import { type WorkspaceContext } from "./types";

export interface WorkspaceRepository {
  /** Memberships, active organization, projects, subscription and feature map. */
  getContext(params: { organizationId?: string; projectId?: string }): Promise<WorkspaceContext>;
  /** Makes an organization the active one; the backend validates the membership. */
  switchOrganization(organizationId: string): Promise<void>;
}
