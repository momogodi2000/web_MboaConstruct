import { denialFromCode } from "@/domain/shared/denial";
import { DomainError, type DomainErrorKind, type FieldError } from "@/domain/shared/errors";

interface RawError {
  code?: unknown;
  message?: unknown;
  field?: unknown;
}

const asString = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

/** Reads the `{"errors":[{code,message,field}]}` envelope (tolerates DRF's raw shapes too). */
export function readErrors(body: unknown): FieldError[] {
  if (body && typeof body === "object" && Array.isArray((body as { errors?: unknown }).errors)) {
    return ((body as { errors: RawError[] }).errors).map((e) => ({
      code: asString(e.code).toUpperCase() || "ERROR",
      message: asString(e.message),
      field: e.field == null ? null : asString(e.field),
    }));
  }
  if (body && typeof body === "object" && "detail" in body) {
    return [{ code: "ERROR", message: asString((body as { detail: unknown }).detail), field: null }];
  }
  return [];
}

/**
 * An entitlement denial is rendered by the backend as several entries: the first carries the
 * reason as its code, and one entry with field "code" carries the reason as its message.
 */
function findDenialCode(errors: FieldError[]): string | null {
  // The "code" bookkeeping entry is the precise reason; generic codes such as
  // PERMISSION_DENIED only count when no precise reason is present.
  for (const e of errors) if (e.field === "code" && denialFromCode(e.message)) return e.message.toUpperCase();
  for (const e of errors) if (e.code !== "PERMISSION_DENIED" && denialFromCode(e.code)) return e.code;
  for (const e of errors) if (denialFromCode(e.code)) return e.code;
  return null;
}

function kindFor(status: number): DomainErrorKind {
  if (status === 401) return "unauthenticated";
  if (status === 402 || status === 403) return "denied";
  if (status === 404) return "not_found";
  if (status === 409) return "conflict";
  if (status === 428) return "precondition_required";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "server";
  return "validation";
}

export function toDomainError(status: number, body: unknown, desktopDownloadUrl: string | null = null): DomainError {
  const errors = readErrors(body);
  const denialCode = findDenialCode(errors);
  const denial = denialFromCode(denialCode);
  let kind = kindFor(status);
  if (denial && (kind === "server" || kind === "denied" || kind === "validation")) kind = "denied";
  const message =
    errors.find((e) => e.field === "message")?.message ||
    errors.find((e) => e.field === null || e.field === "detail")?.message ||
    errors[0]?.message ||
    `HTTP ${status}`;
  const versionEntry = errors.find((e) => e.field === "current_version");
  const currentVersion = versionEntry && /^\d+$/.test(versionEntry.message) ? Number(versionEntry.message) : null;
  // Field errors exclude the entitlement-decision bookkeeping entries.
  const fieldErrors = denial
    ? errors.filter((e) => e.field === null)
    : errors.filter((e) => !["current_version", "detail"].includes(e.field ?? ""));
  return new DomainError({
    kind,
    status,
    code: denialCode ?? errors[0]?.code ?? `HTTP_${status}`,
    message,
    fieldErrors,
    denial,
    currentVersion,
    desktopDownloadUrl: denial === "desktop_exclusive" ? desktopDownloadUrl : null,
  });
}

export const networkError = (cause: unknown): DomainError =>
  new DomainError({ kind: "network", status: 0, code: "NETWORK", message: cause instanceof Error ? cause.message : "Network error" });
