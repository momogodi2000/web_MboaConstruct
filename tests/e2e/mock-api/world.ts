/**
 * Seed data of the mock API. Every sign-in gets its own deep copy ("world") so parallel tests
 * never see each other's writes. Personas are test values only (see README, e2e section).
 */
import catalog from "./catalog.json" with { type: "json" };

export interface CatalogFeature {
  id: string;
  module: string;
  fr: string;
  en: string;
  plan: string;
  roles: string[];
  web_mode: "full" | "read" | "none";
  surfaces: string[];
}

export const CATALOG = catalog as CatalogFeature[];

export const PASSWORD = "Demo-Passw0rd!";
export const MFA_CODE = "123456";

export const PLAN_RANK: Record<string, number> = {
  free_supplier: 0,
  PLAN_DECOUVERTE: 1,
  PLAN_ESSENTIEL: 2,
  PLAN_PROFESSIONNEL: 3,
  PLAN_BUSINESS: 4,
  PLAN_ENTREPRISE: 5,
};

export interface Org {
  id: string;
  name: string;
  plan: string;
  planName: string;
  status: string;
  readOnly: boolean;
  /** Feature IDs switched off by the platform (kill switch). */
  killed: string[];
}

export interface Person {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  mfa: "" | "email" | "totp";
  platform_role: string | null;
  memberships: { org: string; role: string; seat: string }[];
}

export type Row = Record<string, unknown> & { id: string };

export interface World {
  orgs: Org[];
  people: Person[];
  projects: (Row & { org: string; name: string; status: string })[];
  notifications: Row[];
  invitations: Row[];
  prefs: Record<string, unknown>;
  /** Generic collections used by later phases (keyed by resource name). */
  rows: Record<string, Row[]>;
  activeOrg: Record<string, string>;
}

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const ahead = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

export const ORG_SAWA = "11111111-1111-4111-8111-111111111111";
export const ORG_WOURI = "22222222-2222-4222-8222-222222222222";
export const ORG_RO = "33333333-3333-4333-8333-333333333333";
export const PROJECT_A = "aaaaaaaa-0000-4000-8000-000000000001";
export const PROJECT_B = "aaaaaaaa-0000-4000-8000-000000000002";

function person(id: string, email: string, first: string, last: string, memberships: Person["memberships"], extra: Partial<Person> = {}): Person {
  return { id, email, first_name: first, last_name: last, mfa: "", platform_role: null, memberships, ...extra };
}

export function seed(): World {
  const sawa = (role: string, seat = "FULL") => ({ org: ORG_SAWA, role, seat });
  return {
    orgs: [
      { id: ORG_SAWA, name: "BTP Sawa SARL", plan: "PLAN_PROFESSIONNEL", planName: "Professionnel", status: "ACTIVE", readOnly: false, killed: ["M7-09"] },
      { id: ORG_WOURI, name: "Immobilière du Wouri", plan: "PLAN_ESSENTIEL", planName: "Essentiel", status: "ACTIVE", readOnly: false, killed: [] },
      { id: ORG_RO, name: "Bâtisseurs du Nord", plan: "PLAN_ESSENTIEL", planName: "Essentiel", status: "READ_ONLY", readOnly: true, killed: [] },
    ],
    people: [
      person("u-cp", "cp@demo.cm", "Chantal", "Mbarga", [sawa("CP"), { org: ORG_WOURI, role: "CLI", seat: "GUEST" }]),
      person("u-ao", "ao@demo.cm", "Alain", "Owona", [sawa("AO")]),
      person("u-ing", "ing@demo.cm", "Inès", "Ngono", [sawa("ING")]),
      person("u-fin", "fin@demo.cm", "Fabrice", "Nkoulou", [sawa("FIN")]),
      person("u-doc", "doc@demo.cm", "Dorothée", "Ekambi", [sawa("DOC")]),
      person("u-tec", "tec@demo.cm", "Thierry", "Abena", [sawa("TEC", "LIGHT")]),
      person("u-cli", "cli@demo.cm", "Claire", "Fotso", [sawa("CLI", "GUEST")]),
      person("u-fou", "fou@demo.cm", "François", "Kamga", [sawa("FOU", "GUEST")]),
      person("u-str", "str@demo.cm", "Serge", "Tchoupo", [sawa("STR", "GUEST")]),
      person("u-mfa", "mfa@demo.cm", "Martine", "Fouda", [sawa("CP")], { mfa: "email" }),
      person("u-ro", "ro@demo.cm", "Roger", "Onana", [{ org: ORG_RO, role: "CP", seat: "FULL" }]),
      person("u-new", "new@demo.cm", "Nadia", "Essomba", []),
      person("u-sa", "sa@demo.cm", "Samuel", "Biya", [], { platform_role: "platform_owner" }),
      person("u-fm", "fm@demo.cm", "Florence", "Manga", [], { platform_role: "finance_manager" }),
      person("u-rm", "rm@demo.cm", "Richard", "Mballa", [], { platform_role: "release_manager" }),
      person("u-sup", "sup@demo.cm", "Sandrine", "Pouth", [], { platform_role: "support_agent" }),
      person("u-kb", "kb@demo.cm", "Karine", "Bell", [], { platform_role: "content_moderator" }),
      person("u-sales", "sales@demo.cm", "Solange", "Atangana", [], { platform_role: "sales" }),
    ],
    projects: [
      { id: PROJECT_A, org: ORG_SAWA, name: "Immeuble R+4 Bonapriso", status: "IN_PROGRESS", code: "BNP-01" },
      { id: PROJECT_B, org: ORG_SAWA, name: "Pont de la Dibamba", status: "PLANNING", code: "DBB-02" },
      { id: "aaaaaaaa-0000-4000-8000-000000000003", org: ORG_WOURI, name: "Villas Kotto", status: "IN_PROGRESS", code: "KOT-01" },
      { id: "aaaaaaaa-0000-4000-8000-000000000004", org: ORG_RO, name: "Lycée de Garoua", status: "ON_HOLD", code: "GAR-01" },
    ],
    notifications: [
      { id: "n-1", owner: "*", notification_type: "TASK_ASSIGNED", title: "Nouvelle tâche : coulage dalle R+2", message: "Vous avez été assigné à la tâche « Coulage dalle R+2 ».", is_read: false, priority: "HIGH", action_url: `/workspace/${ORG_SAWA}/projects/${PROJECT_A}`, created_at: ago(0.1), organization: ORG_SAWA },
      { id: "n-2", owner: "*", notification_type: "DOCUMENT_SHARED", title: "Plan de ferraillage partagé", message: "Le plan FER-12 rév. C a été partagé avec vous.", is_read: false, priority: "NORMAL", action_url: "https://evil.example.com/phish", created_at: ago(1), organization: ORG_SAWA },
      { id: "n-3", owner: "*", notification_type: "SYSTEM", title: "Maintenance planifiée", message: "Maintenance dimanche de 2 h à 3 h.", is_read: true, priority: "LOW", action_url: "", created_at: ago(3), organization: null },
    ],
    invitations: [
      { id: "inv-1", owner: "new@demo.cm", organization: ORG_WOURI, organization_name: "Immobilière du Wouri", role_name: "Ingénieur", role_key: "ING", expires_at: ahead(5), created_at: ago(2) },
      { id: "inv-2", owner: "cp@demo.cm", organization: ORG_RO, organization_name: "Bâtisseurs du Nord", role_name: "Chef de projet", role_key: "CP", expires_at: ahead(3), created_at: ago(1) },
    ],
    prefs: {
      email_project_updates: true,
      email_task_assigned: true,
      email_report_submitted: true,
      email_invoice_updates: true,
      email_mentions: true,
      email_digest_frequency: "daily",
      browser_push_enabled: false,
      whatsapp_enabled: false,
      sms_enabled: false,
      phone_e164: "",
    },
    rows: {},
    activeOrg: {},
  };
}

/** Effective feature map for one membership, following apps/subscriptions/application/workspace.py. */
export function featureMap(org: Org, role: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of CATALOG) {
    let reason = "";
    if (role === "AO" && f.surfaces.every((s) => s === "DESKTOP" || s === "BACKEND") && !f.roles.includes("AO")) reason = "ROLE_DENIED";
    else if (!f.roles.includes(role)) reason = "ROLE_DENIED";
    else if (org.killed.includes(f.id)) reason = "FEATURE_UNAVAILABLE";
    else if (f.web_mode === "none") reason = "DESKTOP_EXCLUSIVE";
    else if ((PLAN_RANK[org.plan] ?? 0) < (PLAN_RANK[f.plan] ?? 0)) reason = "PLAN_UPGRADE_REQUIRED";
    const allowed = reason === "";
    let writeReason = reason;
    if (allowed && f.web_mode === "read") writeReason = "DESKTOP_EXCLUSIVE";
    if (allowed && org.readOnly) writeReason = "SUBSCRIPTION_READ_ONLY";
    out[f.id] = {
      allowed,
      reason: allowed ? "ALLOWED" : reason,
      can_write: allowed && writeReason === "",
      write_reason: writeReason || "ALLOWED",
      web_mode: f.web_mode,
      surfaces: f.surfaces,
      module: f.module,
    };
  }
  return out;
}
