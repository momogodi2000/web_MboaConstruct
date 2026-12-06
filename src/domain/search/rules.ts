import { type Highlighted, type SearchHit, type SearchType } from "./types";

export const SEARCH_TYPES: readonly SearchType[] = ["PROJECT", "TASK", "DOCUMENT", "INVOICE", "PURCHASE_ORDER", "DAILY_REPORT", "NON_CONFORMITY", "SUPPLIER", "TICKET"];
export const QUERY_MIN = 2;
export const QUERY_MAX = 100;

/** Trims, collapses spaces and caps the length; null when too short to search. */
export function normalizeQuery(raw: string): string | null {
  const q = raw.replace(/\s+/g, " ").trim().slice(0, QUERY_MAX);
  return q.length >= QUERY_MIN ? q : null;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * Splits a plain-text snippet into matched and unmatched parts for every query term (accent and
 * case insensitive). The result is rendered as text nodes: nothing from the server is parsed as HTML.
 */
export function highlight(snippet: string, query: string): Highlighted[] {
  const terms = fold(query)
    .split(" ")
    .filter((t) => t.length >= QUERY_MIN)
    .map(escapeRe);
  if (!terms.length || !snippet) return snippet ? [{ text: snippet, match: false }] : [];
  // Folding keeps one character per character for Latin text, so offsets map back to the original.
  const folded = fold(snippet);
  const same = folded.length === snippet.length;
  const re = new RegExp(terms.join("|"), "g");
  const out: Highlighted[] = [];
  let last = 0;
  for (const m of (same ? folded : snippet.toLowerCase()).matchAll(re)) {
    const start = m.index;
    if (start > last) out.push({ text: snippet.slice(last, start), match: false });
    out.push({ text: snippet.slice(start, start + m[0].length), match: true });
    last = start + m[0].length;
  }
  if (last < snippet.length) out.push({ text: snippet.slice(last), match: false });
  return out;
}

/** Web route of a hit inside the workspace, or null when the record only opens on desktop. */
export function hitHref(orgId: string, hit: SearchHit): string | null {
  const base = `/workspace/${orgId}`;
  const project = hit.projectId ? `?project=${encodeURIComponent(hit.projectId)}` : "";
  switch (hit.type) {
    case "PROJECT":
      return `${base}/projects/${encodeURIComponent(hit.id)}`;
    case "TASK":
      return `${base}/operations/tasks${project}`;
    case "DOCUMENT":
      return `${base}/portal/documents${project}`;
    case "INVOICE":
      return `${base}/portal/invoices${project}`;
    case "DAILY_REPORT":
      return `${base}/operations/site${project}`;
    case "NON_CONFORMITY":
      return `${base}/operations/quality${project}`;
    case "TICKET":
      return `/account/support/tickets/${encodeURIComponent(hit.id)}`;
    default:
      return null;
  }
}
