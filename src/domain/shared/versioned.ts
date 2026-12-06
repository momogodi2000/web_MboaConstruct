/**
 * Records the backend protects with optimistic concurrency (W7): finance invoices, purchase
 * orders, work statements, document approvals and signatures, memberships. Writes carry the
 * version in If-Match; a stale version is a conflict, never a silent overwrite.
 */
export interface Versioned {
  readonly version: number;
}

export const ifMatch = (record: Versioned): string => `"${record.version}"`;
