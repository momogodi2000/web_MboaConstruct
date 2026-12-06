/**
 * "Open in the desktop application" links (Wave 5). The link carries only identifiers that the
 * desktop application checks again after its own sign-in (licence session): a feature ID, an
 * organization, and at most one project or document. Never a token, a name, an e-mail or free
 * text, so a link copied, logged or forged gives nothing away and opens nothing by itself.
 */
export type DesktopTarget =
  | { readonly kind: "feature"; readonly featureId: string; readonly organizationId?: string }
  | { readonly kind: "project"; readonly projectId: string; readonly organizationId: string }
  | { readonly kind: "document"; readonly documentId: string; readonly organizationId: string };

const SCHEME = /^[a-z][a-z0-9+.-]{1,31}$/;
/** Schemes a browser or the OS would treat as something else than the desktop application. */
const RESERVED = new Set(["http", "https", "ws", "wss", "ftp", "file", "data", "blob", "about", "javascript", "vbscript", "mailto", "tel", "sms", "intent", "chrome", "edge", "ms-settings"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FEATURE = /^(?:M\d{1,2}|P0)-\d{2}$/;

/** The configured scheme, or null when it is missing or could open something other than the app. */
export function safeScheme(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim().toLowerCase();
  return SCHEME.test(s) && !RESERVED.has(s) ? s : null;
}

export const isUuid = (v: string | null | undefined): v is string => !!v && UUID.test(v);
export const isFeatureId = (v: string | null | undefined): v is string => !!v && FEATURE.test(v);

/**
 * `<scheme>://open?…` with validated identifiers only; null when anything does not validate
 * (the button is then not shown).
 */
export function desktopDeepLink(rawScheme: string | null | undefined, target: DesktopTarget): string | null {
  const scheme = safeScheme(rawScheme);
  if (!scheme) return null;
  const q = new URLSearchParams();
  switch (target.kind) {
    case "feature":
      if (!isFeatureId(target.featureId)) return null;
      q.set("feature", target.featureId);
      if (target.organizationId !== undefined) {
        if (!isUuid(target.organizationId)) return null;
        q.set("organization", target.organizationId.toLowerCase());
      }
      break;
    case "project":
      if (!isUuid(target.organizationId) || !isUuid(target.projectId)) return null;
      q.set("organization", target.organizationId.toLowerCase());
      q.set("project", target.projectId.toLowerCase());
      break;
    case "document":
      if (!isUuid(target.organizationId) || !isUuid(target.documentId)) return null;
      q.set("organization", target.organizationId.toLowerCase());
      q.set("document", target.documentId.toLowerCase());
      break;
    default:
      return null;
  }
  return `${scheme}://open?${q.toString()}`;
}
