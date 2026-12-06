import { type ReactNode } from "react";

export interface Column<T> {
  readonly key: string;
  readonly header: ReactNode;
  readonly cell: (row: T) => ReactNode;
  readonly numeric?: boolean;
}

/**
 * Accessible data table: caption, column headers with scope, row header on the first column.
 * `scrollLabel`: for a table that may scroll sideways in a narrow column, the scroll area becomes a
 * labelled region reachable with the keyboard (WCAG 2.1.1, axe scrollable-region-focusable).
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  empty,
  scrollLabel,
}: {
  caption: ReactNode;
  columns: readonly Column<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  empty?: ReactNode;
  scrollLabel?: string;
}) {
  return (
    <div className="ce-table-wrap" {...(scrollLabel ? { role: "region", "aria-label": scrollLabel, tabIndex: 0 } : {})}>
      <table className="ce-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={c.numeric ? "ce-num" : undefined}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="ce-muted">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={rowKey(r)}>
                {columns.map((c, i) =>
                  i === 0 ? (
                    <th key={c.key} scope="row" style={{ fontWeight: 600, textTransform: "none", letterSpacing: 0, background: "transparent", color: "var(--ce-text)", fontSize: "inherit", whiteSpace: "normal", borderBottom: "1px solid var(--ce-border)" }}>
                      {c.cell(r)}
                    </th>
                  ) : (
                    <td key={c.key} className={c.numeric ? "ce-num" : undefined}>
                      {c.cell(r)}
                    </td>
                  ),
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({
  page,
  hasNext,
  hasPrevious,
  onPage,
  labels,
}: {
  page: number;
  hasNext: boolean;
  hasPrevious: boolean;
  onPage: (page: number) => void;
  labels: { previous: string; next: string; page: string };
}) {
  if (!hasNext && !hasPrevious) return null;
  return (
    <nav aria-label={labels.page} className="ce-row" style={{ marginTop: 12 }}>
      <button type="button" className="ce-button ce-button--secondary ce-button--small" disabled={!hasPrevious} onClick={() => onPage(page - 1)}>
        {labels.previous}
      </button>
      <span aria-current="page">
        {labels.page} {page}
      </span>
      <button type="button" className="ce-button ce-button--secondary ce-button--small" disabled={!hasNext} onClick={() => onPage(page + 1)}>
        {labels.next}
      </button>
    </nav>
  );
}
