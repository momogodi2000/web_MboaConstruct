import { type CalendarEvent, type CalendarKind, type CalendarRange } from "./types";

export interface CalendarRepository {
  events(organizationId: string, range: CalendarRange, filter: { projectId?: string; kinds?: readonly CalendarKind[] }): Promise<CalendarEvent[]>;
}
