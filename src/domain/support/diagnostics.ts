/**
 * Browser diagnostics for a support request (support_services.md §12): collected only after
 * consent, shown to the user, removable item by item and redacted. Never passwords, tokens,
 * payment credentials, browsing history or unrelated personal information.
 */
export type DiagnosticKey = "browser" | "platform" | "language" | "screen" | "appVersion" | "route" | "time" | "timezone" | "online" | "errors";

export interface DiagnosticItem {
  readonly key: DiagnosticKey;
  readonly value: string;
  /** Required items cannot be removed (none today; kept for the review UI). */
  readonly required: boolean;
}

export interface DiagnosticSource {
  readonly userAgent: string;
  readonly platform: string;
  readonly language: string;
  readonly screen: string;
  readonly appVersion: string;
  readonly href: string;
  readonly timezone: string;
  readonly online: boolean;
  readonly now: Date;
  /** Recent failed API calls of this tab: status, error code and screen only (no bodies). */
  readonly errors: readonly { code: string; path: string; status: number }[];
}

const SENSITIVE_PARAM = /(token|code|key|secret|password|session|auth|sig|signature|otp|email)/i;

/** Route without query string values that could be secrets, without fragment, without ids' meaning. */
export function redactUrl(href: string): string {
  try {
    const u = new URL(href);
    const params = [...u.searchParams.keys()].map((k) => (SENSITIVE_PARAM.test(k) ? `${k}=[redacted]` : `${k}=…`));
    return `${u.pathname}${params.length ? `?${params.join("&")}` : ""}`;
  } catch {
    return "";
  }
}

const EMAIL = /[^\s@/]+@[^\s@/]+\.[^\s@/]+/g;
const LONG_TOKEN = /[A-Za-z0-9_-]{32,}/g;

/** Free text (error messages) with e-mail addresses and long opaque tokens masked. */
export const redactText = (s: string): string => s.replace(EMAIL, "[email]").replace(LONG_TOKEN, "[token]");

export function collectDiagnostics(src: DiagnosticSource): DiagnosticItem[] {
  const items: DiagnosticItem[] = [
    { key: "browser", value: redactText(src.userAgent).slice(0, 300), required: false },
    { key: "platform", value: src.platform, required: false },
    { key: "language", value: src.language, required: false },
    { key: "screen", value: src.screen, required: false },
    { key: "appVersion", value: src.appVersion, required: false },
    { key: "route", value: redactUrl(src.href), required: false },
    { key: "time", value: src.now.toISOString(), required: false },
    { key: "timezone", value: src.timezone, required: false },
    { key: "online", value: src.online ? "online" : "offline", required: false },
  ];
  if (src.errors.length) {
    const lines = src.errors.slice(-10).map((e) => `${e.status} ${redactText(e.code)} ${redactUrl(`https://x${e.path}`)}`);
    items.push({ key: "errors", value: lines.join("\n"), required: false });
  }
  return items.filter((i) => i.value !== "");
}

/** The package sent to the API: only the items the user kept, as key → value. */
export const diagnosticsPayload = (items: readonly DiagnosticItem[], kept: ReadonlySet<DiagnosticKey>): Record<string, string> =>
  Object.fromEntries(items.filter((i) => i.required || kept.has(i.key)).map((i) => [i.key, i.value]));
