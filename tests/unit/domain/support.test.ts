import { describe, expect, it } from "vitest";
import { canActOnTickets, CONSOLE_SECTIONS, consoleSections, sectionFromSegment, sectionSegment } from "@/domain/support/console";
import { collectDiagnostics, diagnosticsPayload, type DiagnosticSource, redactText, redactUrl } from "@/domain/support/diagnostics";
import {
  ALWAYS_AVAILABLE,
  canCustomerCancel,
  canCustomerReopen,
  canCustomerReply,
  canRate,
  isFinal,
  isSpam,
  isTicketReference,
  looksLikeSecret,
  priorityTone,
  slaState,
  splitIncidents,
  staffTransitions,
  statusTone,
  TICKET_STATUSES,
  validateMessage,
  validatePublicRequest,
  validateSatisfaction,
  validateTicket,
  visibleToOrgAdmin,
} from "@/domain/support/rules";
import { type Incident, type NewTicket, type PublicRequest, type Ticket } from "@/domain/support/types";
import { securityTxt } from "@/domain/site/security-txt";

const ticket = (over: Partial<Ticket> = {}): Ticket => ({
  id: "t",
  reference: "CEP-SUP-2026-000001",
  subject: "s",
  description: "d",
  status: "OPEN",
  priority: "P3",
  department: "TECHNICAL",
  categoryName: "",
  module: "",
  channel: "WEB",
  organizationId: "org",
  organizationName: "Org",
  projectId: null,
  requesterName: "R",
  requesterEmail: "r@x.cm",
  sharedWithOrganization: false,
  assigneeName: "",
  createdAt: "2026-12-01T08:00:00Z",
  updatedAt: "2026-12-01T08:00:00Z",
  firstResponseAt: null,
  firstResponseDue: null,
  resolutionDue: null,
  resolvedAt: null,
  resolutionSummary: "",
  satisfactionRated: false,
  ...over,
});

const newTicket = (over: Partial<NewTicket> = {}): NewTicket => ({
  subject: "Export vide",
  description: "Le PDF est vide.",
  department: "TECHNICAL",
  categoryId: "",
  module: "M4",
  urgency: "P3",
  organizationId: null,
  projectId: null,
  shareWithOrganization: false,
  diagnosticsId: null,
  ...over,
});

const request = (over: Partial<PublicRequest> = {}): PublicRequest => ({
  kind: "CONTACT",
  name: "Awa",
  email: "awa@example.cm",
  phone: "",
  company: "",
  country: "",
  message: "Bonjour",
  preferredDate: "",
  consent: true,
  website: "",
  ...over,
});

const codes = (e: readonly { field: string | null; message: string }[]) => e.map((x) => `${x.field}:${x.message}`);

describe("support rules", () => {
  it("ticket life cycle: final states, staff transitions and customer actions", () => {
    expect(TICKET_STATUSES).toHaveLength(13);
    expect(isFinal("CLOSED")).toBe(true);
    expect(isFinal("RESOLVED")).toBe(false);
    expect(staffTransitions("NEW")).toContain("ASSIGNED");
    expect(staffTransitions("CANCELLED")).toEqual([]);
    expect(staffTransitions("RESOLVED")).toEqual(["CLOSED", "REOPENED"]);
    expect(canCustomerReopen(ticket({ status: "RESOLVED" }))).toBe(true);
    expect(canCustomerReopen(ticket({ status: "OPEN" }))).toBe(false);
    expect(canCustomerCancel(ticket({ status: "NEW" }))).toBe(true);
    expect(canCustomerCancel(ticket({ status: "IN_PROGRESS" }))).toBe(false);
    expect(canCustomerReply(ticket({ status: "CANCELLED" }))).toBe(false);
    expect(canCustomerReply(ticket({ status: "AWAITING_CUSTOMER" }))).toBe(true);
    expect(canRate(ticket({ status: "RESOLVED" }))).toBe(true);
    expect(canRate(ticket({ status: "RESOLVED", satisfactionRated: true }))).toBe(false);
    expect(ALWAYS_AVAILABLE).toEqual(["SECURITY", "BILLING", "LICENSING"]);
  });

  it("references, tones and SLA countdown", () => {
    expect(isTicketReference(" cep-sup-2026-000031 ")).toBe(true);
    expect(isTicketReference("CEP-SUP-26-1")).toBe(false);
    expect(["P1", "P2", "P3", "P4"].map((p) => priorityTone(p as "P1"))).toEqual(["danger", "warning", "info", "neutral"]);
    expect(["CLOSED", "AWAITING_CUSTOMER", "ESCALATED", "DUPLICATE", "OPEN"].map((s) => statusTone(s as "OPEN"))).toEqual(["success", "warning", "danger", "neutral", "info"]);
    const now = new Date("2026-12-06T10:00:00Z");
    expect(slaState(null, null, now)).toEqual({ state: "none", minutes: 0 });
    expect(slaState("2026-12-06T11:00:00Z", null, now)).toEqual({ state: "running", minutes: 60 });
    expect(slaState("2026-12-06T09:30:00Z", null, now)).toEqual({ state: "breached", minutes: 30 });
    expect(slaState("2026-12-06T09:30:00Z", "2026-12-06T09:00:00Z", now).state).toBe("met");
    expect(slaState("2026-12-06T09:30:00Z", "2026-12-06T09:45:00Z", now).state).toBe("breached");
  });

  it("holds back anything that looks like a secret", () => {
    for (const s of ["mot de passe: azerty", "PIN 1234", "cvv 123", "code de vérification 123456", "4111 1111 1111 1111", "sk_live_abcdefgh123", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sig"]) {
      expect(looksLikeSecret(s), s).toBe(true);
    }
    for (const s of ["Le rapport du 12/11 est vide", "Projet BNP-01, tâche 42", "Appelez le 699 00 00 00"]) expect(looksLikeSecret(s), s).toBe(false);
  });

  it("validates tickets, messages and satisfaction", () => {
    expect(validateTicket(newTicket())).toEqual([]);
    expect(codes(validateTicket(newTicket({ subject: " ", description: "", department: "X" as "GENERAL", urgency: "P9" as "P1" })))).toEqual([
      "subject:required",
      "description:required",
      "department:required",
      "urgency:required",
    ]);
    expect(codes(validateTicket(newTicket({ subject: "x".repeat(201), description: "y".repeat(10_001) })))).toEqual(["subject:too_long", "description:too_long"]);
    expect(codes(validateTicket(newTicket({ steps: "password: hunter2" })))).toEqual(["steps:secret_detected"]);
    expect(codes(validateMessage(""))).toEqual(["body:required"]);
    expect(codes(validateMessage("z".repeat(10_001), "reason"))).toEqual(["reason:too_long"]);
    expect(codes(validateMessage("mon pin: 4321"))).toEqual(["body:secret_detected"]);
    expect(validateSatisfaction({ rating: 4 })).toEqual([]);
    expect(codes(validateSatisfaction({ effort: 9, comment: "c".repeat(2001) }))).toEqual(["rating:required", "effort:invalid_choice", "comment:too_long"]);
  });

  it("validates public requests and spots the honeypot", () => {
    expect(validatePublicRequest(request())).toEqual([]);
    expect(codes(validatePublicRequest(request({ name: "", email: "x", message: "", consent: false })))).toEqual(["name:required", "email:invalid_email", "message:required", "consent:required"]);
    expect(codes(validatePublicRequest(request({ kind: "DEMO", preferredDate: "demain" })))).toEqual(["company:required", "preferredDate:invalid_date"]);
    expect(codes(validatePublicRequest(request({ message: "m".repeat(5001) })))).toEqual(["message:too_long"]);
    expect(codes(validatePublicRequest(request({ kind: "SECURITY", message: "token sk_live_123456789abc" })))).toEqual(["message:secret_detected"]);
    expect(isSpam(request({ website: "http://spam" }))).toBe(true);
    expect(isSpam(request())).toBe(false);
  });

  it("org admins only see shared requests of their organization", () => {
    expect(visibleToOrgAdmin(ticket({ sharedWithOrganization: true }), "org")).toBe(true);
    expect(visibleToOrgAdmin(ticket({ sharedWithOrganization: false }), "org")).toBe(false);
    expect(visibleToOrgAdmin(ticket({ sharedWithOrganization: true }), "other")).toBe(false);
  });

  it("splits incidents into ongoing, scheduled and recent history", () => {
    const now = new Date("2026-12-06T10:00:00Z");
    const i = (id: string, status: Incident["status"], startedAt: string, extra: Partial<Incident> = {}): Incident => ({ id, title: id, status, components: ["API"], message: "", startedAt, resolvedAt: null, scheduledFor: null, ...extra });
    const list = [
      i("a1", "INVESTIGATING", "2026-12-06T08:00:00Z"),
      i("a2", "MONITORING", "2026-12-06T09:00:00Z"),
      i("s1", "SCHEDULED", "2026-12-08T00:00:00Z", { scheduledFor: "2026-12-08T00:00:00Z" }),
      i("s0", "SCHEDULED", "2026-12-07T00:00:00Z", { scheduledFor: "2026-12-07T00:00:00Z" }),
      i("past", "SCHEDULED", "2026-12-01T00:00:00Z", { scheduledFor: "2026-12-01T00:00:00Z" }),
      i("h1", "RESOLVED", "2026-12-01T00:00:00Z", { resolvedAt: "2026-12-01T01:00:00Z" }),
      i("old", "RESOLVED", "2026-09-01T00:00:00Z", { resolvedAt: "2026-09-01T01:00:00Z" }),
    ];
    const r = splitIncidents(list, now);
    expect(r.active.map((x) => x.id)).toEqual(["a2", "a1"]);
    expect(r.scheduled.map((x) => x.id)).toEqual(["s0", "s1"]);
    expect(r.history.map((x) => x.id)).toEqual(["h1"]);
  });
});

describe("browser diagnostics", () => {
  const src: DiagnosticSource = {
    userAgent: "Mozilla/5.0 user@example.cm abcdefghijklmnopqrstuvwxyz0123456789ABCD",
    platform: "Win32",
    language: "fr-FR",
    screen: "1920×1080",
    appVersion: "0.19.0",
    href: "https://app.test/fr/workspace/x/projects?token=abc&page=2#frag",
    timezone: "Africa/Douala",
    online: false,
    now: new Date("2026-12-06T10:00:00Z"),
    errors: [{ status: 500, code: "SERVER_ERROR", path: "/api/v1/projects/?email=a@b.cm" }],
  };

  it("redacts URLs and free text", () => {
    expect(redactUrl(src.href)).toBe("/fr/workspace/x/projects?token=[redacted]&page=…");
    expect(redactUrl("not a url")).toBe("");
    expect(redactText("contact a.b@c.cm key abcdefghijklmnopqrstuvwxyz0123456789")).toBe("contact [email] key [token]");
  });

  it("collects, shows and sends only what the user kept", () => {
    const items = collectDiagnostics(src);
    const byKey = Object.fromEntries(items.map((i) => [i.key, i.value]));
    expect(byKey.browser).toBe("Mozilla/5.0 [email] [token]");
    expect(byKey.route).not.toContain("abc");
    expect(byKey.online).toBe("offline");
    expect(byKey.errors).toBe("500 SERVER_ERROR /api/v1/projects/?email=[redacted]");
    expect(collectDiagnostics({ ...src, errors: [], appVersion: "" }).some((i) => i.key === "errors" || i.key === "appVersion")).toBe(false);
    expect(diagnosticsPayload(items, new Set(["browser", "route"]))).toEqual({ browser: byKey.browser, route: byKey.route });
  });
});

describe("support console navigation", () => {
  it("has 21 sections gated by platform sub-role", () => {
    expect(CONSOLE_SECTIONS).toHaveLength(21);
    expect(consoleSections("platform_owner")).toHaveLength(21);
    expect(consoleSections("support_agent")).toHaveLength(21);
    expect(consoleSections("content_moderator")).toEqual(["overview", "knowledgeBase", "cannedResponses", "bugReports", "featureRequests"]);
    expect(consoleSections("finance_manager")).toEqual([]);
    expect(consoleSections(null)).toEqual([]);
    expect(canActOnTickets("support_agent")).toBe(true);
    expect(canActOnTickets("content_moderator")).toBe(false);
  });

  it("maps sections to URL segments and back", () => {
    expect(sectionSegment("overview")).toBe("");
    expect(sectionSegment("knowledgeBase")).toBe("knowledge-base");
    expect(sectionFromSegment(undefined)).toBe("overview");
    expect(sectionFromSegment("customer-success")).toBe("customerSuccess");
    expect(sectionFromSegment("nope")).toBeNull();
  });
});

describe("security.txt", () => {
  it("lists contacts, an expiry under a year and the policy", () => {
    const txt = securityTxt({ siteUrl: "https://constructease.test/", email: " security@constructease.test ", now: new Date("2026-12-06T10:00:00Z") });
    expect(txt).toBe(
      [
        "Contact: mailto:security@constructease.test",
        "Contact: https://constructease.test/fr/security",
        "Expires: 2027-06-04T00:00:00Z",
        "Preferred-Languages: fr, en",
        "Canonical: https://constructease.test/.well-known/security.txt",
        "Policy: https://constructease.test/fr/security",
        "",
      ].join("\n"),
    );
    expect(securityTxt({ siteUrl: "https://x.test", email: "", now: new Date() })).not.toContain("mailto:");
  });
});
