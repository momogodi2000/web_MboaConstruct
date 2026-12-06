import { type DenialReason } from "./denial";

/** A field-level validation message returned by the API. */
export interface FieldError {
  readonly field: string | null;
  readonly code: string;
  readonly message: string;
}

export type DomainErrorKind =
  | "unauthenticated"
  | "denied"
  | "not_found"
  | "validation"
  | "conflict"
  | "precondition_required"
  | "rate_limited"
  | "network"
  | "server";

/** Every failure crossing the domain boundary is a DomainError. */
export class DomainError extends Error {
  readonly kind: DomainErrorKind;
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: readonly FieldError[];
  readonly denial: DenialReason | null;
  /** Current server version of the record (409 VERSION_CONFLICT only). */
  readonly currentVersion: number | null;
  /** Link to download the desktop application, sent with DESKTOP_EXCLUSIVE. */
  readonly desktopDownloadUrl: string | null;

  constructor(init: {
    kind: DomainErrorKind;
    status: number;
    code: string;
    message: string;
    fieldErrors?: readonly FieldError[];
    denial?: DenialReason | null;
    currentVersion?: number | null;
    desktopDownloadUrl?: string | null;
  }) {
    super(init.message);
    this.name = "DomainError";
    this.kind = init.kind;
    this.status = init.status;
    this.code = init.code;
    this.fieldErrors = init.fieldErrors ?? [];
    this.denial = init.denial ?? null;
    this.currentVersion = init.currentVersion ?? null;
    this.desktopDownloadUrl = init.desktopDownloadUrl ?? null;
  }

  /** Messages keyed by field, for forms. Non-field errors are under "_". */
  fieldMessages(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const e of this.fieldErrors) {
      const key = e.field ?? "_";
      if (!(key in out)) out[key] = e.message;
    }
    return out;
  }
}

export const isDomainError = (value: unknown): value is DomainError => value instanceof DomainError;

/** Throws a client-side validation error (same shape as a 400 from the API). */
export function invalid(errors: readonly FieldError[]): never {
  throw new DomainError({ kind: "validation", status: 400, code: "VALIDATION_ERROR", message: errors[0]?.message ?? "Invalid input.", fieldErrors: errors });
}
