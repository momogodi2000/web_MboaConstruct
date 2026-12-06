"use client";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { agenda, CALENDAR_KINDS, eventsOn, isoDay, monthGrid, parseDay, shiftMonth, toIcs } from "@/domain/calendar/rules";
import { type CalendarEvent, type CalendarKind } from "@/domain/calendar/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { Badge, Button, EmptyState, PageHeader, type Tone } from "@/presentation/design-system/components";
import { SelectField } from "@/presentation/design-system/form";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

const TONE: Record<CalendarKind, Tone> = {
  TASK: "info",
  MILESTONE: "accent",
  INSPECTION: "warning",
  MEETING: "neutral",
  DELIVERY: "info",
  LEAVE: "neutral",
  PERMIT_EXPIRY: "danger",
  APPROVAL_DUE: "warning",
  INVOICE_DUE: "warning",
};

const tag = (locale: string) => (locale === "en" ? "en-GB" : "fr-FR");

function EventLine({ e, locale }: { e: CalendarEvent; locale: string }) {
  const t = useTranslations("work.calendar");
  const time = e.allDay || e.start.length === 10 ? t("allDay") : new Intl.DateTimeFormat(tag(locale), { timeStyle: "short" }).format(new Date(e.start));
  return (
    <>
      <Badge tone={TONE[e.kind] ?? "neutral"}>{t(`kind_${e.kind}`)}</Badge> <span className="ce-small">{time}</span> <span>{e.title}</span>
      {e.projectName && <span className="ce-small ce-muted"> · {e.projectName}</span>}
      {e.location && <span className="ce-small ce-muted"> · {e.location}</span>}
    </>
  );
}

function download(name: string, ics: string) {
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Month calendar and agenda of what concerns the user: tasks, inspections, meetings, due dates. */
export function WorkCalendar() {
  const t = useTranslations("work.calendar");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const [anchor, setAnchor] = useState(() => shiftMonth(new Date(), 0));
  const [view, setView] = useState<"month" | "agenda">("month");
  const [kind, setKind] = useState<CalendarKind | "">("");
  const [projectId, setProjectId] = useState("");
  const filter = { projectId: projectId || undefined, kinds: kind ? [kind] : undefined };
  const query = useApiQuery(["work", w.orgId, "calendar", isoDay(anchor), kind, projectId], () => c.calendar.month(w.orgId, anchor, filter));
  const weeks = useMemo(() => monthGrid(anchor), [anchor]);
  const today = isoDay(new Date());
  const month = new Intl.DateTimeFormat(tag(locale), { month: "long", year: "numeric" }).format(anchor);
  const weekday = (d: string, style: "long" | "short") => new Intl.DateTimeFormat(tag(locale), { weekday: style }).format(parseDay(d));
  const dayLabel = (d: string) => new Intl.DateTimeFormat(tag(locale), { dateStyle: "full" }).format(parseDay(d));
  const inMonth = (d: string) => parseDay(d).getMonth() === anchor.getMonth();
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="ce-row" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div className="ce-row" role="group" aria-label={t("navigation")} style={{ gap: 4 }}>
          <Button variant="secondary" size="small" onClick={() => setAnchor(shiftMonth(anchor, -1))}>
            {t("previous")}
          </Button>
          <Button variant="secondary" size="small" onClick={() => setAnchor(shiftMonth(new Date(), 0))}>
            {t("today")}
          </Button>
          <Button variant="secondary" size="small" onClick={() => setAnchor(shiftMonth(anchor, 1))}>
            {t("next")}
          </Button>
        </div>
        <div className="ce-row" role="group" aria-label={t("view")} style={{ gap: 4 }}>
          {(["month", "agenda"] as const).map((v) => (
            <Button key={v} size="small" variant={view === v ? "primary" : "secondary"} aria-pressed={view === v} onClick={() => setView(v)}>
              {t(`view_${v}`)}
            </Button>
          ))}
        </div>
        <SelectField
          label={t("kind")}
          value={kind}
          onChange={(e) => setKind(e.target.value as CalendarKind | "")}
          options={[{ value: "", label: t("allKinds") }, ...CALENDAR_KINDS.map((k) => ({ value: k, label: t(`kind_${k}`) }))]}
          style={{ maxWidth: 220 }}
        />
        <SelectField
          label={t("project")}
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          options={[{ value: "", label: t("allProjects") }, ...w.ctx.projects.map((p) => ({ value: p.id, label: p.name }))]}
          style={{ maxWidth: 280 }}
        />
        <Button variant="secondary" size="small" disabled={!query.data?.length} onClick={() => query.data && download(`constructease-${isoDay(anchor).slice(0, 7)}.ics`, toIcs(query.data, `ConstructEase — ${month}`))}>
          {t("exportIcs")}
        </Button>
      </div>
      <h2 aria-live="polite" style={{ textTransform: "capitalize" }}>
        {month}
      </h2>
      <AsyncContent query={query} orgId={w.orgId}>
        {(events) =>
          view === "month" ? (
            <div className="ce-table-wrap" role="region" aria-label={t("caption", { month })} tabIndex={0}>
              <table className="ce-table ce-calendar">
                <caption className="ce-sr-only">{t("caption", { month })}</caption>
                <thead>
                  <tr>
                    {weeks[0]!.map((d) => (
                      <th key={d} scope="col">
                        <abbr title={weekday(d, "long")}>{weekday(d, "short")}</abbr>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {weeks.map((week) => (
                    <tr key={week[0]}>
                      {week.map((d) => {
                        const list = eventsOn(d, events);
                        return (
                          <td key={d} data-outside={inMonth(d) ? undefined : "true"} data-today={d === today ? "true" : undefined} style={{ verticalAlign: "top", minWidth: 110 }}>
                            <div className="ce-small" aria-hidden="true" style={{ fontWeight: d === today ? 700 : 400, opacity: inMonth(d) ? 1 : 0.6 }}>
                              {parseDay(d).getDate()}
                            </div>
                            <span className="ce-sr-only">{dayLabel(d)}</span>
                            {list.length > 0 && (
                              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 4 }}>
                                {list.map((e) => (
                                  <li key={e.id} className="ce-small">
                                    <EventLine e={e} locale={locale} />
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : events.length === 0 ? (
            <EmptyState title={t("empty")} />
          ) : (
            <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 12 }} aria-label={t("agenda")}>
              {agenda(events).map(([d, list]) => (
                <li key={d}>
                  <h3 style={{ margin: "0 0 4px", textTransform: "capitalize" }}>{dayLabel(d)}</h3>
                  <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 4 }}>
                    {list.map((e) => (
                      <li key={e.id}>
                        <EventLine e={e} locale={locale} />
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )
        }
      </AsyncContent>
      <p className="ce-small ce-muted">{t("note")}</p>
    </>
  );
}
