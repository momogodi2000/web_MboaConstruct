import { type Page } from "@/domain/shared/page";
import { type User } from "@/domain/identity/types";
import { type components } from "../api/schema.generated";

type S = components["schemas"];

export const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : v == null ? fallback : String(v));
export const strOrNull = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
export const num = (v: unknown, fallback = 0): number => (typeof v === "number" ? v : typeof v === "string" && v !== "" && !Number.isNaN(Number(v)) ? Number(v) : fallback);
export const numOrNull = (v: unknown): number | null => (v == null || v === "" ? null : Number.isNaN(Number(v)) ? null : Number(v));
export const bool = (v: unknown): boolean => v === true;
export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** DRF page (after envelope normalization) → domain page. Plain arrays are accepted too. */
export function toPage<T, R>(raw: { count: number; next?: string | null; previous?: string | null; results: R[] } | R[] | undefined, map: (r: R) => T): Page<T> {
  if (!raw) return { items: [], count: 0, hasNext: false, hasPrevious: false };
  if (Array.isArray(raw)) return { items: raw.map(map), count: raw.length, hasNext: false, hasPrevious: false };
  return { items: raw.results.map(map), count: raw.count, hasNext: !!raw.next, hasPrevious: !!raw.previous };
}

export function toUser(u: S["User"]): User {
  return {
    id: u.id,
    email: u.email,
    firstName: u.first_name,
    lastName: u.last_name,
    emailVerified: u.email_verified,
    preferredLanguage: u.preferred_language === "en" ? "en" : "fr",
    timezone: u.timezone,
    mfaEnabled: u.mfa_enabled,
    mfaMethod: u.mfa_method,
    platformRole: u.platform_role ?? null,
    eulaAccepted: u.eula_accepted,
    dateJoined: u.date_joined,
  };
}
