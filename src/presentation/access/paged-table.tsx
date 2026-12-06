"use client";
import { useTranslations } from "next-intl";
import { type ReactNode } from "react";
import { type Page } from "@/domain/shared/page";
import { type DomainError } from "@/domain/shared/errors";
import { type Column, DataTable, Pagination } from "@/presentation/design-system/table";
import { AsyncContent } from "./async-content";

/** Loading/error/denial handling + accessible table + pagination for one paged query. */
export function PagedTable<T>({
  caption,
  columns,
  rowKey,
  paged,
  empty,
  orgId,
}: {
  caption: ReactNode;
  columns: readonly Column<T>[];
  rowKey: (row: T) => string;
  paged: { page: number; setPage: (p: number) => void; query: { data: Page<T> | undefined; error: DomainError | null; isPending: boolean; refetch: () => unknown } };
  empty?: ReactNode;
  orgId?: string;
}) {
  const tc = useTranslations("common");
  return (
    <AsyncContent query={paged.query} orgId={orgId}>
      {(p) => (
        <>
          <DataTable caption={caption} columns={columns} rows={p.items} rowKey={rowKey} empty={empty ?? tc("none")} />
          {(p.hasNext || p.hasPrevious) && (
            <Pagination page={paged.page} hasNext={p.hasNext} hasPrevious={p.hasPrevious} onPage={paged.setPage} labels={{ previous: tc("previous"), next: tc("next"), page: tc("page") }} />
          )}
        </>
      )}
    </AsyncContent>
  );
}
