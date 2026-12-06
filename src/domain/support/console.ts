import { type PlatformSubRole } from "../platform/types";
import { type TicketView } from "./types";

/**
 * The 21 navigation items of the Super Admin support center (support_services.md §14). The
 * seven support permission groups map onto platform sub-roles (plan, Wave 2): agents and
 * supervisors are `support_agent`, the knowledge-base editor is `content_moderator`. The API
 * still authorizes every call; this only decides what the console shows.
 */
export type ConsoleSection =
  | "overview"
  | "inbox"
  | "conversations"
  | "tickets"
  | "mine"
  | "unassigned"
  | "escalated"
  | "overdue"
  | "customers"
  | "departments"
  | "agents"
  | "sla"
  | "knowledgeBase"
  | "cannedResponses"
  | "bugReports"
  | "featureRequests"
  | "complaints"
  | "customerSuccess"
  | "incidents"
  | "analytics"
  | "settings";

export const CONSOLE_SECTIONS: readonly ConsoleSection[] = [
  "overview",
  "inbox",
  "conversations",
  "tickets",
  "mine",
  "unassigned",
  "escalated",
  "overdue",
  "customers",
  "departments",
  "agents",
  "sla",
  "knowledgeBase",
  "cannedResponses",
  "bugReports",
  "featureRequests",
  "complaints",
  "customerSuccess",
  "incidents",
  "analytics",
  "settings",
];

/** Ticket list sections and the API view they request. */
export const TICKET_VIEWS: Partial<Record<ConsoleSection, TicketView>> = { tickets: "all", mine: "mine", unassigned: "unassigned", escalated: "escalated", overdue: "overdue" };

const BY_ROLE: Partial<Record<PlatformSubRole, readonly ConsoleSection[] | "*">> = {
  platform_owner: "*",
  support_agent: "*",
  content_moderator: ["overview", "knowledgeBase", "cannedResponses", "featureRequests", "bugReports"],
};

export function consoleSections(role: PlatformSubRole | null): ConsoleSection[] {
  const allowed = role ? BY_ROLE[role] : undefined;
  if (!allowed) return [];
  return allowed === "*" ? [...CONSOLE_SECTIONS] : CONSOLE_SECTIONS.filter((s) => allowed.includes(s));
}

/** URL segment of a section (/super-admin/support/<segment>). */
export const sectionSegment = (s: ConsoleSection): string => (s === "overview" ? "" : s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`));

export function sectionFromSegment(segment: string | undefined): ConsoleSection | null {
  if (!segment) return "overview";
  return CONSOLE_SECTIONS.find((s) => sectionSegment(s) === segment) ?? null;
}

/** Agents act on tickets; editors only read them. */
export const canActOnTickets = (role: PlatformSubRole | null): boolean => role === "platform_owner" || role === "support_agent";
