/**
 * Handover and warranty (Wave 4, M4/M5/M16): the works handed over to the client, the warranty
 * (defects liability) period, and the defects the client reports during it. Planned endpoints.
 */
export interface Warranty {
  readonly projectId: string;
  readonly projectName: string;
  readonly handoverDate: string;
  readonly warrantyEndsAt: string;
  /** Retention release as the contract states it; the web computes nothing. */
  readonly retentionReleaseOn: string | null;
}

export type DefectSeverity = "MINOR" | "MAJOR" | "CRITICAL";
export type DefectStatus = "REPORTED" | "ACKNOWLEDGED" | "IN_PROGRESS" | "RESOLVED" | "REJECTED" | "CLOSED";

export interface Defect {
  readonly id: string;
  readonly reference: string;
  readonly projectId: string;
  readonly projectName: string;
  readonly title: string;
  readonly description: string;
  readonly location: string;
  readonly severity: DefectSeverity;
  readonly status: DefectStatus;
  readonly reportedAt: string;
  readonly reportedByName: string;
  readonly responseDueAt: string | null;
  readonly resolutionNote: string;
  /** Transitions the server allows the current user. */
  readonly allowedTransitions: readonly DefectStatus[];
}

export interface DefectInput {
  readonly projectId: string;
  readonly title: string;
  readonly description: string;
  readonly location: string;
  readonly severity: DefectSeverity;
}
