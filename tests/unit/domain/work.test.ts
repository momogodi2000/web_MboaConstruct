import { describe, expect, it } from "vitest";
import { blockReason, canDecide, countByKind, isOverdue, sortInbox, validateDecision } from "@/domain/approvals/rules";
import { type ApprovalItem } from "@/domain/approvals/types";
import { agenda, eventsOn, isoDay, monthGrid, monthRange, parseDay, shiftMonth, startDay, toIcs } from "@/domain/calendar/rules";
import { type CalendarEvent } from "@/domain/calendar/types";
import { highlight, hitHref, normalizeQuery } from "@/domain/search/rules";
import { type SearchHit } from "@/domain/search/types";

const item = (over: Partial<ApprovalItem> = {}): ApprovalItem => ({
  id: "ap",
  kind: "INVOICE",
  objectId: "o",
  reference: "FAC-1",
  title: "t",
  projectId: null,
  projectName: null,
  requestedById: "u-ing",
  requestedByName: "Inès",
  requestedAt: "2026-12-01T08:00:00Z",
  dueAt: "2026-12-10T08:00:00Z",
  amount: null,
  step: 1,
  steps: 1,
  stepName: "Validation",
  state: "PENDING",
  canDecide: true,
  blockedBy: null,
  version: 1,
  history: [],
  ...over,
});

describe("approval rules", () => {
  it("never offers self-approval, and follows the server flags otherwise", () => {
    expect(canDecide(item(), "u-cp")).toBe(true);
    expect(canDecide(item(), "u-ing")).toBe(false);
    expect(blockReason(item(), "u-ing")).toBe("SELF_APPROVAL");
    expect(canDecide(item({ canDecide: false }), "u-cp")).toBe(false);
    expect(blockReason(item({ canDecide: false }), "u-cp")).toBe("NOT_ASSIGNED");
    expect(blockReason(item({ blockedBy: "READ_ONLY", canDecide: false }), "u-cp")).toBe("READ_ONLY");
    expect(blockReason(item({ state: "APPROVED" }), "u-cp")).toBe("ALREADY_DECIDED");
    expect(blockReason(item(), "u-cp")).toBeNull();
  });

  it("requires a reason to reject or return, not to approve", () => {
    expect(validateDecision("APPROVE", "")).toEqual([]);
    expect(validateDecision("REJECT", " no ")[0]?.field).toBe("comment");
    expect(validateDecision("RETURN", "Pièce manquante")).toEqual([]);
    expect(validateDecision("APPROVE", "x".repeat(1001))[0]?.code).toBe("max_length");
  });

  it("sorts overdue first, then by due date, then by age, and counts pending per kind", () => {
    const now = new Date("2026-12-06T12:00:00Z");
    const a = item({ id: "a", dueAt: "2026-12-20T00:00:00Z" });
    const b = item({ id: "b", dueAt: "2026-12-01T00:00:00Z" });
    const c = item({ id: "c", dueAt: null, requestedAt: "2026-11-01T00:00:00Z" });
    const d = item({ id: "d", dueAt: null, requestedAt: "2026-10-01T00:00:00Z", kind: "EXPENSE" });
    expect(isOverdue(b, now)).toBe(true);
    expect(isOverdue(item({ state: "APPROVED", dueAt: "2026-12-01T00:00:00Z" }), now)).toBe(false);
    expect(sortInbox([a, c, d, b], now).map((i) => i.id)).toEqual(["b", "a", "d", "c"]);
    expect(countByKind([a, b, d, item({ state: "REJECTED" })])).toEqual({ INVOICE: 2, EXPENSE: 1 });
  });
});

describe("search rules", () => {
  it("normalizes the query and refuses one-character searches", () => {
    expect(normalizeQuery("  dalle   R+2 ")).toBe("dalle R+2");
    expect(normalizeQuery(" a ")).toBeNull();
    expect(normalizeQuery("x".repeat(150))).toHaveLength(100);
  });

  it("highlights every term, accent and case insensitive, as text only", () => {
    const parts = highlight("Coulage de la dalle R+2, béton C25/30", "DALLE beton");
    expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual(["dalle", "béton"]);
    expect(parts.map((p) => p.text).join("")).toBe("Coulage de la dalle R+2, béton C25/30");
    expect(highlight("<b>x</b> (a+b)", "(a+b)").filter((p) => p.match).map((p) => p.text)).toEqual(["(a+b)"]);
    expect(highlight("texte", "x")).toEqual([{ text: "texte", match: false }]);
    expect(highlight("", "abc")).toEqual([]);
  });

  it("links hits to their web page, or to nothing when they only open on desktop", () => {
    const hit = (type: SearchHit["type"], projectId: string | null = "p 1"): SearchHit => ({ type, id: "id/1", title: "", snippet: "", projectId, projectName: null, updatedAt: null });
    expect(hitHref("o", hit("PROJECT"))).toBe("/workspace/o/projects/id%2F1");
    expect(hitHref("o", hit("TASK"))).toBe("/workspace/o/operations/tasks?project=p%201");
    expect(hitHref("o", hit("DOCUMENT", null))).toBe("/workspace/o/portal/documents");
    expect(hitHref("o", hit("INVOICE"))).toContain("/portal/invoices?project=");
    expect(hitHref("o", hit("DAILY_REPORT"))).toContain("/operations/site");
    expect(hitHref("o", hit("NON_CONFORMITY"))).toContain("/operations/quality");
    expect(hitHref("o", hit("TICKET"))).toBe("/account/support/tickets/id%2F1");
    expect(hitHref("o", hit("SUPPLIER"))).toBeNull();
    expect(hitHref("o", hit("PURCHASE_ORDER"))).toBeNull();
  });
});

const ev = (over: Partial<CalendarEvent>): CalendarEvent => ({ id: "e", kind: "TASK", title: "T", start: "2026-12-10", end: null, allDay: true, projectId: null, projectName: null, location: null, ...over });

describe("calendar rules", () => {
  it("builds Monday-first month grids that cover the whole month", () => {
    const dec = monthGrid(new Date(2026, 11, 15));
    expect(dec[0]![0]).toBe("2026-11-30");
    expect(dec.at(-1)![6]).toBe("2027-01-03");
    expect(dec.flat()).toContain("2026-12-31");
    expect(dec.every((w) => w.length === 7)).toBe(true);
    const feb = monthGrid(new Date(2027, 1, 1));
    expect(feb[0]![0]).toBe("2027-02-01");
    expect(feb).toHaveLength(4);
    expect(monthRange(new Date(2026, 11, 1))).toEqual({ from: "2026-11-30", to: "2027-01-03" });
    expect(isoDay(shiftMonth(new Date(2026, 11, 31), 1))).toBe("2027-01-01");
    expect(isoDay(parseDay("2026-02-28"))).toBe("2026-02-28");
  });

  it("places multi-day events on each day and groups the agenda by day", () => {
    const events = [ev({ id: "a", start: "2026-12-10", end: "2026-12-12" }), ev({ id: "b", start: "2026-12-11T09:00:00", allDay: false }), ev({ id: "c", start: "2026-12-11" })];
    expect(eventsOn("2026-12-11", events).map((e) => e.id)).toEqual(["a", "c", "b"]);
    expect(eventsOn("2026-12-13", events)).toEqual([]);
    expect(startDay(events[1]!)).toBe("2026-12-11");
    expect(agenda(events).map(([d, l]) => [d, l.map((e) => e.id)])).toEqual([
      ["2026-12-10", ["a"]],
      ["2026-12-11", ["c", "b"]],
    ]);
  });

  it("exports RFC 5545 iCalendar with escaping, exclusive all-day ends and folded lines", () => {
    const ics = toIcs(
      [
        ev({ id: "a", title: "Coulage; dalle, R+2", start: "2026-12-10", end: "2026-12-12", projectName: "Immeuble\nBonapriso", location: "Douala" }),
        ev({ id: "b", title: "Réunion de chantier hebdomadaire avec le bureau de contrôle et le maître d'ouvrage délégué", start: "2026-12-11T14:00:00Z", end: "2026-12-11T15:00:00Z", allDay: false }),
        ev({ id: "c", title: "Point", start: "2026-12-12T08:00:00Z", allDay: false }),
      ],
      "Mon calendrier",
      new Date("2026-12-06T10:00:00Z"),
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261213");
    expect(ics).toContain("SUMMARY:Coulage\\; dalle\\, R+2");
    expect(ics).toContain("DESCRIPTION:Immeuble\\nBonapriso");
    expect(ics).toContain("DTSTART:20261211T140000Z\r\nDTEND:20261211T150000Z");
    expect(ics).toContain("DTSTAMP:20261206T100000Z");
    expect(ics).not.toMatch(/DTSTART:20261212T080000Z\r\nDTEND/);
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(ics).toMatch(/\r\n /);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});
