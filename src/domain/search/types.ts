/** Permission-aware global search (Wave 3). The server only returns records the user may read. */
export type SearchType = "PROJECT" | "TASK" | "DOCUMENT" | "INVOICE" | "PURCHASE_ORDER" | "DAILY_REPORT" | "NON_CONFORMITY" | "SUPPLIER" | "TICKET";

export interface SearchHit {
  readonly type: SearchType;
  readonly id: string;
  readonly title: string;
  /** Plain text excerpt (never HTML); matches are highlighted on the client. */
  readonly snippet: string;
  readonly projectId: string | null;
  readonly projectName: string | null;
  readonly updatedAt: string | null;
}

export interface SearchQuery {
  readonly q: string;
  readonly type?: SearchType;
  readonly projectId?: string;
}

export interface Highlighted {
  readonly text: string;
  readonly match: boolean;
}
