"use client";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, type FormEvent, useId, useState } from "react";
import { hitHref, highlight, normalizeQuery, QUERY_MAX, QUERY_MIN, SEARCH_TYPES } from "@/domain/search/rules";
import { type SearchHit, type SearchType } from "@/domain/search/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { Badge, Button, EmptyState, PageHeader } from "@/presentation/design-system/components";
import { SelectField, TextField } from "@/presentation/design-system/form";
import { Pagination } from "@/presentation/design-system/table";
import { formatDate } from "@/presentation/format";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { Link, usePathname, useRouter } from "@/presentation/i18n/navigation";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

function Snippet({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlight(text, query).map((p, i) => (p.match ? <mark key={i}>{p.text}</mark> : <Fragment key={i}>{p.text}</Fragment>))}
    </>
  );
}

function Hit({ hit, query, orgId }: { hit: SearchHit; query: string; orgId: string }) {
  const t = useTranslations("work.search");
  const locale = useLocale();
  const href = hitHref(orgId, hit);
  return (
    <li className="ce-card" style={{ padding: 12 }}>
      <div className="ce-row" style={{ gap: 8, flexWrap: "wrap" }}>
        <Badge tone="info">{t(`type_${hit.type}`)}</Badge>
        {href ? (
          <Link href={href}>
            <Snippet text={hit.title} query={query} />
          </Link>
        ) : (
          <strong>
            <Snippet text={hit.title} query={query} />
          </strong>
        )}
      </div>
      <p className="ce-small" style={{ margin: "6px 0 0" }}>
        <Snippet text={hit.snippet} query={query} />
      </p>
      <p className="ce-small ce-muted" style={{ margin: "4px 0 0" }}>
        {[hit.projectName, hit.updatedAt ? t("updated", { date: formatDate(hit.updatedAt, locale) }) : null, href ? null : t("desktopOnly")].filter(Boolean).join(" · ")}
      </p>
    </li>
  );
}

/**
 * Global search. The server only returns what the user may read, and the page never shows a
 * total: counts and snippets cannot reveal records outside the user's permissions.
 */
export function GlobalSearch() {
  const t = useTranslations("work.search");
  const tc = useTranslations("common");
  const c = useContainer();
  const w = useWorkspace();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const initial = params.get("q") ?? "";
  const [draft, setDraft] = useState(initial);
  const [type, setType] = useState<SearchType | "">((params.get("type") as SearchType | null) ?? "");
  const [page, setPage] = useState(1);
  const q = normalizeQuery(initial);
  const resultsId = useId();
  const query = useApiQuery(["work", w.orgId, "search", q, type, page], () => c.search.search(w.orgId, { q: q ?? "", type: type || undefined }, page), { enabled: !!q });
  const [tooShort, setTooShort] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = normalizeQuery(draft);
    setTooShort(!next);
    if (!next) return;
    setPage(1);
    const search = new URLSearchParams({ q: next, ...(type ? { type } : {}) });
    router.replace(`${pathname}?${search.toString()}`);
  };
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <form role="search" className="ce-row" style={{ gap: 8, alignItems: "flex-end", flexWrap: "wrap" }} onSubmit={submit} aria-label={t("title")}>
        <TextField
          label={t("query")}
          type="search"
          value={draft}
          maxLength={QUERY_MAX}
          onChange={(e) => setDraft(e.target.value)}
          error={tooShort ? t("tooShort", { min: QUERY_MIN }) : undefined}
          aria-controls={resultsId}
          style={{ minWidth: 280 }}
        />
        <SelectField
          label={t("type")}
          value={type}
          onChange={(e) => {
            setType(e.target.value as SearchType | "");
            setPage(1);
          }}
          options={[{ value: "", label: t("allTypes") }, ...SEARCH_TYPES.map((s) => ({ value: s, label: t(`type_${s}`) }))]}
          style={{ maxWidth: 220 }}
        />
        <Button type="submit">{t("submit")}</Button>
      </form>
      <section id={resultsId} aria-live="polite" aria-label={t("results")} style={{ marginTop: 16 }}>
        {!q ? (
          <p className="ce-muted">{t("hint")}</p>
        ) : (
          <AsyncContent query={query} orgId={w.orgId}>
            {(p) =>
              p.items.length === 0 ? (
                <EmptyState title={t("noResults", { q })}>{t("noResultsHint")}</EmptyState>
              ) : (
                <>
                  <h2 className="ce-sr-only">{t("resultsFor", { q })}</h2>
                  <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
                    {p.items.map((hit) => (
                      <Hit key={`${hit.type}-${hit.id}`} hit={hit} query={q} orgId={w.orgId} />
                    ))}
                  </ul>
                  <Pagination page={page} hasNext={p.hasNext} hasPrevious={p.hasPrevious} onPage={setPage} labels={{ previous: tc("previous"), next: tc("next"), page: tc("page") }} />
                </>
              )
            }
          </AsyncContent>
        )}
      </section>
    </>
  );
}

/** Search box of the workspace top bar: opens the search page with the query. */
export function WorkspaceSearchBox() {
  const t = useTranslations("work.search");
  const w = useWorkspace();
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState("");
  return (
    <form
      role="search"
      aria-label={t("title")}
      className="ce-row"
      style={{ gap: 4 }}
      onSubmit={(e) => {
        e.preventDefault();
        const q = normalizeQuery(value);
        router.push(q ? `/workspace/${w.orgId}/search?q=${encodeURIComponent(q)}` : `/workspace/${w.orgId}/search`);
      }}
    >
      <label htmlFor={id} className="ce-sr-only">
        {t("query")}
      </label>
      <input id={id} type="search" className="ce-input" style={{ minHeight: 32, width: 200 }} placeholder={t("placeholder")} maxLength={QUERY_MAX} value={value} onChange={(e) => setValue(e.target.value)} />
      <Button type="submit" size="small" variant="secondary">
        {t("submit")}
      </Button>
    </form>
  );
}
