/** Personal and project calendar (Wave 3 "My Workspace" aggregation). */
export type CalendarKind = "TASK" | "MILESTONE" | "INSPECTION" | "MEETING" | "DELIVERY" | "LEAVE" | "PERMIT_EXPIRY" | "APPROVAL_DUE" | "INVOICE_DUE";

export interface CalendarEvent {
  readonly id: string;
  readonly kind: CalendarKind;
  readonly title: string;
  /** ISO date (all-day) or date-time. */
  readonly start: string;
  readonly end: string | null;
  readonly allDay: boolean;
  readonly projectId: string | null;
  readonly projectName: string | null;
  readonly location: string | null;
}

export interface CalendarRange {
  /** Inclusive local dates, YYYY-MM-DD. */
  readonly from: string;
  readonly to: string;
}
