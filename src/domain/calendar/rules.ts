import { type CalendarEvent, type CalendarKind, type CalendarRange } from "./types";

export const CALENDAR_KINDS: readonly CalendarKind[] = ["TASK", "MILESTONE", "INSPECTION", "MEETING", "DELIVERY", "LEAVE", "PERMIT_EXPIRY", "APPROVAL_DUE", "INVOICE_DUE"];

const pad = (n: number) => String(n).padStart(2, "0");
/** Local calendar date of a Date, YYYY-MM-DD. */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Parses YYYY-MM-DD as a local date (no UTC shift). */
export function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Local day an event starts on (date-times are read in the viewer's time zone). */
export const startDay = (e: CalendarEvent) => (e.allDay || e.start.length === 10 ? e.start.slice(0, 10) : isoDay(new Date(e.start)));
function endDay(e: CalendarEvent): string {
  if (!e.end) return startDay(e);
  return e.allDay || e.end.length === 10 ? e.end.slice(0, 10) : isoDay(new Date(e.end));
}

/** Weeks (Monday first) covering the month of `anchor`, each a list of 7 local dates. */
export function monthGrid(anchor: Date): string[][] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  let day = addDays(first, -offset);
  const weeks: string[][] = [];
  do {
    const week: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      week.push(isoDay(day));
      day = addDays(day, 1);
    }
    weeks.push(week);
  } while (day.getMonth() === anchor.getMonth());
  return weeks;
}

/** The range fetched for a month view: the whole visible grid. */
export function monthRange(anchor: Date): CalendarRange {
  const weeks = monthGrid(anchor);
  return { from: weeks[0]![0]!, to: weeks[weeks.length - 1]![6]! };
}

export const shiftMonth = (anchor: Date, by: number) => new Date(anchor.getFullYear(), anchor.getMonth() + by, 1);

/** Events that cover a local day (multi-day events appear on each day). */
export function eventsOn(day: string, events: readonly CalendarEvent[]): CalendarEvent[] {
  return events.filter((e) => startDay(e) <= day && day <= endDay(e)).sort((a, b) => a.start.localeCompare(b.start));
}

/** Agenda: events grouped by start day, in order. */
export function agenda(events: readonly CalendarEvent[]): [string, CalendarEvent[]][] {
  const by = new Map<string, CalendarEvent[]>();
  for (const e of [...events].sort((a, b) => a.start.localeCompare(b.start))) {
    const d = startDay(e);
    by.set(d, [...(by.get(d) ?? []), e]);
  }
  return [...by.entries()];
}

// ----- iCalendar export (RFC 5545), generated on the client from what the user already sees -----

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsDate = (day: string) => day.replace(/-/g, "");
const icsDateTime = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Folds lines longer than 75 octets (RFC 5545 §3.1). */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

export function toIcs(events: readonly CalendarEvent[], name: string, stamp: Date = new Date()): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ETS MONTHE NETWORK//ConstructEase Pro//FR", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${icsText(name)}`];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${icsText(e.id)}@constructease`, `DTSTAMP:${icsDateTime(stamp.toISOString())}`);
    if (e.allDay || e.start.length === 10) {
      const last = endDay(e);
      lines.push(`DTSTART;VALUE=DATE:${icsDate(startDay(e))}`, `DTEND;VALUE=DATE:${icsDate(isoDay(addDays(parseDay(last), 1)))}`);
    } else {
      lines.push(`DTSTART:${icsDateTime(e.start)}`);
      if (e.end) lines.push(`DTEND:${icsDateTime(e.end)}`);
    }
    lines.push(`SUMMARY:${icsText(e.title)}`, `CATEGORIES:${e.kind}`);
    if (e.projectName) lines.push(`DESCRIPTION:${icsText(e.projectName)}`);
    if (e.location) lines.push(`LOCATION:${icsText(e.location)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
