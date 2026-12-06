/**
 * Customer support service (support_services.md; plan Wave 2, Sprint 19). The backend context
 * `apps/support` is planned; every shape here follows the planned contract (see
 * infrastructure/api/planned.ts) and is re-checked against docs/api/openapi.yml each sprint.
 */

/** 13 ticket states (support_services.md §8). */
export type TicketStatus =
  | "NEW"
  | "OPEN"
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "AWAITING_CUSTOMER"
  | "AWAITING_INTERNAL"
  | "ESCALATED"
  | "SCHEDULED"
  | "RESOLVED"
  | "CLOSED"
  | "REOPENED"
  | "CANCELLED"
  | "DUPLICATE";

/** P1 Critical … P4 Low. Customers only give an urgency hint; staff set the final priority. */
export type Priority = "P1" | "P2" | "P3" | "P4";

/** The 10 configurable departments seeded by the backend. */
export type DepartmentCode =
  | "GENERAL"
  | "TECHNICAL"
  | "BILLING"
  | "LICENSING"
  | "FUNCTIONAL"
  | "SECURITY"
  | "SUCCESS"
  | "FEEDBACK"
  | "ENTERPRISE"
  | "SALES";

export type TicketChannel = "WEB" | "DESKTOP" | "EMAIL" | "CHAT" | "PUBLIC_FORM";

/** Anonymous requests from the public site (help center contact, sales, demo, security). */
export type PublicRequestKind = "CONTACT" | "SALES" | "DEMO" | "SECURITY";

export interface Department {
  readonly code: DepartmentCode;
  readonly name: string;
  /** Opening hours as published by the department (free text, already localized). */
  readonly hours: string;
  readonly isOnline: boolean;
}

export interface SupportCategory {
  readonly id: string;
  readonly name: string;
  readonly department: DepartmentCode;
  readonly parentId: string | null;
}

export interface Ticket {
  readonly id: string;
  /** CEP-SUP-YYYY-NNNNNN */
  readonly reference: string;
  readonly subject: string;
  readonly description: string;
  readonly status: TicketStatus;
  readonly priority: Priority;
  readonly department: DepartmentCode;
  readonly categoryName: string;
  readonly module: string;
  readonly channel: TicketChannel;
  readonly organizationId: string | null;
  readonly organizationName: string;
  readonly projectId: string | null;
  readonly requesterName: string;
  readonly requesterEmail: string;
  /** Shared with the organization's administrators (otherwise private to the requester). */
  readonly sharedWithOrganization: boolean;
  readonly assigneeName: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly firstResponseAt: string | null;
  readonly firstResponseDue: string | null;
  readonly resolutionDue: string | null;
  readonly resolvedAt: string | null;
  readonly resolutionSummary: string;
  readonly satisfactionRated: boolean;
}

export interface TicketMessage {
  readonly id: string;
  readonly authorName: string;
  readonly fromStaff: boolean;
  readonly body: string;
  readonly createdAt: string;
}

/** Staff-only note: never returned to customers (separate endpoint). */
export interface InternalNote {
  readonly id: string;
  readonly authorName: string;
  readonly body: string;
  readonly createdAt: string;
}

export interface TicketEvent {
  readonly id: string;
  readonly kind: string;
  readonly fromStatus: TicketStatus | null;
  readonly toStatus: TicketStatus | null;
  readonly actorName: string;
  readonly note: string;
  readonly createdAt: string;
}

/**
 * What a support agent may see of a customer (support_services.md §15): never passwords,
 * secrets, payment credentials or project records.
 */
export interface CustomerProfile {
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly language: string;
  readonly organizationName: string;
  readonly role: string;
  readonly subscriptionStatus: string;
  readonly planName: string;
  readonly supportTier: string;
  readonly accountStatus: string;
  readonly deviceCount: number | null;
  readonly previousTickets: number | null;
  readonly openIncidents: number | null;
}

export type EscalationType = "AGENT" | "DEPARTMENT" | "ENGINEERING" | "BILLING" | "SECURITY" | "MANAGEMENT" | "SLA_BREACH" | "CRITICAL_INCIDENT";

export interface NewTicket {
  readonly subject: string;
  readonly description: string;
  readonly department: DepartmentCode;
  readonly categoryId: string;
  readonly module: string;
  /** Urgency hint only. */
  readonly urgency: Priority;
  readonly organizationId: string | null;
  readonly projectId: string | null;
  readonly shareWithOrganization: boolean;
  readonly diagnosticsId: string | null;
  /** Bug report details (optional). */
  readonly expected?: string;
  readonly actual?: string;
  readonly steps?: string;
}

export interface PublicRequest {
  readonly kind: PublicRequestKind;
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly company: string;
  readonly country: string;
  readonly message: string;
  /** Demo requests: preferred date (ISO date). */
  readonly preferredDate: string;
  readonly consent: boolean;
  /** Honeypot: must stay empty (spam protection; the API also rate-limits). */
  readonly website: string;
}

export interface Satisfaction {
  readonly rating: 1 | 2 | 3 | 4 | 5;
  readonly resolved: boolean;
  readonly moreHelp: boolean;
  /** Customer effort score, 1 (very easy) … 5 (very hard); optional. */
  readonly effort: number | null;
  readonly comment: string;
}

/** Live chat (REST fallback of the planned WebSocket channel: ordered, recoverable messages). */
export type ConversationStatus = "WAITING" | "ACTIVE" | "ENDED" | "CONVERTED";

export interface Conversation {
  readonly id: string;
  readonly status: ConversationStatus;
  readonly department: DepartmentCode;
  readonly ticketReference: string | null;
  readonly createdAt: string;
}

export interface ChatMessage {
  readonly id: string;
  readonly seq: number;
  readonly fromStaff: boolean;
  readonly authorName: string;
  readonly body: string;
  readonly createdAt: string;
}

export interface ChatAvailability {
  readonly online: boolean;
  readonly hours: string;
}

/** Knowledge base (17 categories; bilingual, versioned on the backend). */
export interface KbCategory {
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly articleCount: number;
}

export interface KbArticleSummary {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly categorySlug: string;
  readonly categoryName: string;
  readonly kind: "ARTICLE" | "TUTORIAL" | "FAQ";
  readonly updatedAt: string;
}

export interface KbArticle extends KbArticleSummary {
  /** Plain text with blank-line paragraphs (rendered as text, never as HTML). */
  readonly body: string;
  readonly videoUrl: string | null;
  readonly modules: readonly string[];
}

export type KbStatus = "DRAFT" | "REVIEW" | "PUBLISHED" | "ARCHIVED";

export interface KbAdminArticle extends KbArticleSummary {
  readonly status: KbStatus;
  readonly helpfulCount: number;
  readonly unhelpfulCount: number;
}

/** Product feedback: 10 types share one lifecycle of 10 states. */
export type FeedbackStatus =
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "NEEDS_CLARIFICATION"
  | "ACCEPTED"
  | "PLANNED"
  | "IN_DEVELOPMENT"
  | "RELEASED"
  | "DECLINED"
  | "DUPLICATE"
  | "ARCHIVED";

export type FeedbackType =
  | "FEATURE_REQUEST"
  | "IMPROVEMENT"
  | "USABILITY"
  | "PERFORMANCE"
  | "BUG_REPORT"
  | "DOCUMENTATION"
  | "TRANSLATION"
  | "INTEGRATION"
  | "PRICING"
  | "OTHER";

export interface Feedback {
  readonly id: string;
  readonly type: FeedbackType;
  readonly title: string;
  readonly description: string;
  readonly module: string;
  readonly status: FeedbackStatus;
  readonly organizationName: string;
  readonly createdAt: string;
}

export type ComplaintType = "SERVICE" | "BILLING" | "SUPPORT_QUALITY" | "PRIVACY" | "SECURITY" | "DATA_ACCESS" | "CONTRACTUAL";

export interface Complaint {
  readonly id: string;
  readonly reference: string;
  readonly type: ComplaintType;
  readonly subject: string;
  readonly status: TicketStatus;
  readonly organizationName: string;
  readonly createdAt: string;
}

export type IncidentStatus = "INVESTIGATING" | "IDENTIFIED" | "MONITORING" | "RESOLVED" | "SCHEDULED";

/** Public component names only: no infrastructure detail. */
export type IncidentComponent = "PLATFORM" | "API" | "AUTHENTICATION" | "PAYMENTS" | "SYNC" | "DOCUMENTS" | "NOTIFICATIONS";

export interface Incident {
  readonly id: string;
  readonly title: string;
  readonly status: IncidentStatus;
  readonly components: readonly IncidentComponent[];
  readonly message: string;
  readonly startedAt: string;
  readonly resolvedAt: string | null;
  readonly scheduledFor: string | null;
}

/** Read-only support access requested by an agent, approved by the customer (v5 §13.2). */
export type AccessStatus = "PENDING" | "APPROVED" | "DENIED" | "REVOKED" | "EXPIRED";

export interface AccessRequest {
  readonly id: string;
  readonly ticketReference: string;
  readonly agentName: string;
  readonly reason: string;
  readonly scope: string;
  readonly durationMinutes: number;
  readonly status: AccessStatus;
  readonly expiresAt: string | null;
  readonly createdAt: string;
}

export interface SupportAgent {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly departments: readonly DepartmentCode[];
  readonly groups: readonly string[];
  readonly isOnline: boolean;
  readonly openTickets: number;
}

export interface SlaPolicy {
  readonly id: string;
  readonly name: string;
  readonly supportTier: string;
  readonly priority: Priority;
  readonly firstResponseMinutes: number;
  readonly resolutionMinutes: number | null;
  readonly businessHoursOnly: boolean;
}

export interface CannedResponse {
  readonly id: string;
  readonly title: string;
  readonly language: string;
  readonly body: string;
  readonly department: DepartmentCode | null;
}

/** One metric as computed by the API; the web never derives or estimates support metrics. */
export interface SupportMetric {
  readonly key: string;
  readonly value: number | null;
  readonly unit: "count" | "percent" | "minutes" | "score";
}

export interface SuccessAccount {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly planName: string;
  readonly healthStatus: "HEALTHY" | "AT_RISK" | "CRITICAL" | "UNKNOWN";
  readonly onboardingProgress: number | null;
  readonly openTickets: number;
  readonly lastContactAt: string | null;
}

/** Ticket list views of the Super Admin console. */
export type TicketView = "all" | "mine" | "unassigned" | "escalated" | "overdue";

export interface TicketFilters {
  readonly view: TicketView;
  readonly status?: TicketStatus | "";
  readonly priority?: Priority | "";
  readonly department?: DepartmentCode | "";
  readonly search?: string;
}
