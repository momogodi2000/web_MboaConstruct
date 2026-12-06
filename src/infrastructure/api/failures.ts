/**
 * The last failed API calls of this browser tab (status, error code, API path), kept in memory
 * only, for support diagnostics the user chooses to attach. No bodies, no headers, no tokens.
 */
export interface RecordedFailure {
  readonly status: number;
  readonly code: string;
  readonly path: string;
}

const MAX = 10;
const buffer: RecordedFailure[] = [];

export function recordFailure(f: RecordedFailure): void {
  if (typeof window === "undefined") return;
  buffer.push(f);
  if (buffer.length > MAX) buffer.shift();
}

export const recentFailures = (): readonly RecordedFailure[] => [...buffer];

export const clearFailures = (): void => {
  buffer.length = 0;
};
