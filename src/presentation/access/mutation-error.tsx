"use client";
import { useTranslations } from "next-intl";
import { type DomainError } from "@/domain/shared/errors";
import { ConflictNotice, ErrorView } from "./error-view";

/** Field messages of a validation error, translated when the message is a validation key. */
export function useFieldErrors(error: DomainError | null): Record<string, string> {
  const tv = useTranslations("validation");
  if (!error) return {};
  const out: Record<string, string> = {};
  for (const [field, message] of Object.entries(error.fieldMessages())) out[field] = tv.has(message) ? tv(message) : message;
  return out;
}

/**
 * Feedback of a failed write: conflicts offer a reload (never last-write-wins), denials get
 * their own screen, field errors stay next to their inputs and anything else is an alert.
 */
export function MutationError({
  error,
  onReload,
  orgId,
  canManageBilling,
  inlineFields = [],
}: {
  error: DomainError | null;
  onReload?: () => void;
  orgId?: string;
  canManageBilling?: boolean;
  /** Field names rendered inline by the form; other field errors are listed here. */
  inlineFields?: readonly string[];
}) {
  const tv = useTranslations("validation");
  if (!error) return null;
  if (error.kind === "conflict" && onReload) return <ConflictNotice error={error} onReload={onReload} />;
  if (error.kind === "validation") {
    const rest = error.fieldErrors.filter((f) => !f.field || !inlineFields.includes(f.field));
    if (rest.length === 0) return null;
    return (
      <div role="alert" className="ce-alert ce-alert--danger">
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {rest.map((f, i) => (
            <li key={i}>{tv.has(f.message) ? tv(f.message) : f.message}</li>
          ))}
        </ul>
      </div>
    );
  }
  return <ErrorView error={error} orgId={orgId} canManageBilling={canManageBilling} />;
}
