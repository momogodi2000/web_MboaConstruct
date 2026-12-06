import { type CalendarRepository } from "@/domain/calendar/ports";
import { monthRange } from "@/domain/calendar/rules";
import { type CalendarEvent, type CalendarKind } from "@/domain/calendar/types";

export function calendarUseCases(repo: CalendarRepository) {
  return {
    /** Every event of the visible month grid (leading and trailing days included). */
    month(organizationId: string, anchor: Date, filter: { projectId?: string; kinds?: readonly CalendarKind[] } = {}): Promise<CalendarEvent[]> {
      return repo.events(organizationId, monthRange(anchor), filter);
    },
  };
}
