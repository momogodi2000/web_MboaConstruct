/**
 * Sprint 19 — customer support service. The backend context `apps/support` is planned and not
 * yet in docs/api/openapi.yml on develop: these routes follow the planned shape used by
 * src/infrastructure/api/planned.ts (endpoint families of support_services.md §26).
 * Knowledge base and public incidents are shared, read-only module data (anonymous calls have
 * no world); tickets, chats and feedback live in each session's world.
 */
import { type Ctx, denied, err, fieldErrors, newId, nowIso, ok, page, type Reply, route, type Route, type Session } from "../kit.ts";
import { ORG_SAWA, type Row, type World } from "../world.ts";
import { me } from "./core.ts";

const prm = (c: Ctx, k: string): string => c.params[k] ?? "";
const s = (c: Ctx, k: string) => (typeof c.body[k] === "string" ? (c.body[k] as string) : "");
const en = (c: Ctx) => String(c.headers["accept-language"] ?? "").startsWith("en");
const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const ahead = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const CLOSED = ["RESOLVED", "CLOSED", "CANCELLED", "DUPLICATE"];

function rows(w: World, key: string, init: () => Row[]): Row[] {
  w.rows[key] ??= init();
  return w.rows[key]!;
}

// ----- knowledge base (module data, bilingual) -----

const KB_CATEGORIES: [string, string, string][] = [
  ["getting-started", "Bien démarrer", "Getting started"],
  ["account-registration", "Création de compte", "Account registration"],
  ["authentication", "Authentification", "Authentication"],
  ["install-windows", "Installation sous Windows", "Installation on Windows"],
  ["install-linux", "Installation sous Linux", "Installation on Linux"],
  ["license-activation", "Activation de licence", "License activation"],
  ["plans", "Formules d'abonnement", "Subscription plans"],
  ["payments", "Paiements", "Payments"],
  ["offline", "Utilisation hors ligne", "Offline usage"],
  ["sync", "Synchronisation", "Synchronization"],
  ["troubleshooting", "Dépannage", "Troubleshooting"],
  ["security", "Sécurité des données", "Data security"],
  ["modules", "Les modules fonctionnels", "Functional modules"],
  ["faq", "Questions fréquentes", "FAQ"],
  ["tutorials", "Tutoriels vidéo", "Video tutorials"],
  ["release-notes", "Notes de version", "Release notes"],
  ["known-issues", "Problèmes connus", "Known issues"],
];

interface Art {
  slug: string;
  category: string;
  kind: "ARTICLE" | "TUTORIAL" | "FAQ";
  fr: [string, string, string];
  en: [string, string, string];
  status: string;
  helpful: number;
  unhelpful: number;
}

const ARTICLES: Art[] = [
  {
    slug: "premiere-connexion",
    category: "getting-started",
    kind: "ARTICLE",
    fr: ["Première connexion au portail", "Se connecter, choisir son organisation et ouvrir l'espace de travail.", "Ouvrez la page de connexion et saisissez votre adresse e-mail et votre mot de passe.\n\nSi votre compte appartient à plusieurs organisations, choisissez celle dans laquelle vous voulez travailler."],
    en: ["Signing in for the first time", "Sign in, choose your organization and open the workspace.", "Open the sign-in page and enter your e-mail address and password.\n\nIf your account belongs to several organizations, choose the one you want to work in."],
    status: "PUBLISHED",
    helpful: 12,
    unhelpful: 1,
  },
  {
    slug: "reinitialiser-mot-de-passe",
    category: "authentication",
    kind: "ARTICLE",
    fr: ["Réinitialiser son mot de passe", "Recevoir un lien de réinitialisation par e-mail.", "Sur la page de connexion, choisissez « Mot de passe oublié ».\n\nLe support ne vous demandera jamais votre mot de passe."],
    en: ["Resetting your password", "Receive a reset link by e-mail.", "On the sign-in page, choose “Forgot password”.\n\nSupport will never ask for your password."],
    status: "PUBLISHED",
    helpful: 8,
    unhelpful: 0,
  },
  {
    slug: "synchronisation-hors-ligne",
    category: "sync",
    kind: "ARTICLE",
    fr: ["Synchroniser après un travail hors ligne", "Ce qui se passe quand l'application de bureau retrouve le réseau.", "L'application de bureau envoie les modifications en file d'attente dès que la connexion revient.\n\nLes conflits sont signalés dans le centre de synchronisation."],
    en: ["Syncing after working offline", "What happens when the desktop app is back online.", "The desktop app sends queued changes as soon as the connection is back.\n\nConflicts are reported in the Sync Center."],
    status: "PUBLISHED",
    helpful: 5,
    unhelpful: 2,
  },
  {
    slug: "faq-paiement-mobile-money",
    category: "faq",
    kind: "FAQ",
    fr: ["Puis-je payer par Mobile Money ?", "Moyens de paiement acceptés.", "Oui : MTN Mobile Money et Orange Money sont acceptés, ainsi que la carte bancaire selon le pays."],
    en: ["Can I pay with Mobile Money?", "Accepted payment methods.", "Yes: MTN Mobile Money and Orange Money are accepted, as well as cards depending on the country."],
    status: "PUBLISHED",
    helpful: 20,
    unhelpful: 1,
  },
  {
    slug: "faq-hors-ligne",
    category: "faq",
    kind: "FAQ",
    fr: ["Le portail web fonctionne-t-il hors ligne ?", "Web et bureau.", "Le portail web demande une connexion. Le travail hors ligne se fait dans l'application de bureau."],
    en: ["Does the web portal work offline?", "Web and desktop.", "The web portal needs a connection. Offline work happens in the desktop app."],
    status: "PUBLISHED",
    helpful: 9,
    unhelpful: 0,
  },
  {
    slug: "tutoriel-creer-projet",
    category: "tutorials",
    kind: "TUTORIAL",
    fr: ["Tutoriel : créer un projet", "Étapes pas à pas.", "Ce tutoriel montre la création d'un projet dans l'application de bureau."],
    en: ["Tutorial: creating a project", "Step by step.", "This tutorial shows how to create a project in the desktop app."],
    status: "PUBLISHED",
    helpful: 3,
    unhelpful: 0,
  },
  {
    slug: "brouillon-nouvelle-facturation",
    category: "payments",
    kind: "ARTICLE",
    fr: ["Nouvelle facturation (brouillon)", "En cours de rédaction.", "Brouillon."],
    en: ["New billing (draft)", "Being written.", "Draft."],
    status: "DRAFT",
    helpful: 0,
    unhelpful: 0,
  },
];

const catName = (slug: string, english: boolean) => {
  const c = KB_CATEGORIES.find((x) => x[0] === slug);
  return c ? (english ? c[2] : c[1]) : slug;
};

function summary(a: Art, english: boolean) {
  const [title, sum] = english ? a.en : a.fr;
  return { slug: a.slug, title, summary: sum, category: a.category, category_name: catName(a.category, english), kind: a.kind, updated_at: "2026-11-20T09:00:00Z" };
}

const published = () => ARTICLES.filter((a) => a.status === "PUBLISHED");
const kbAdmin = (w: World) => rows(w, "s:kb", () => ARTICLES.map((a) => ({ id: a.slug, ...summary(a, false), status: a.status, helpful_count: a.helpful, unhelpful_count: a.unhelpful })));

// ----- incidents: public module data; staff edit their world's copy -----

const PUBLIC_INCIDENTS: Row[] = [
  { id: "inc-maint-1", title: "Maintenance planifiée des paiements", status: "SCHEDULED", components: ["PAYMENTS"], message: "Les paiements seront indisponibles pendant 30 minutes.", started_at: ahead(48), resolved_at: null, scheduled_for: ahead(48) },
  { id: "inc-old-1", title: "Lenteurs de synchronisation", status: "RESOLVED", components: ["SYNC"], message: "Résolu.", started_at: ago(72), resolved_at: ago(70), scheduled_for: null },
];
const staffIncidents = (w: World) => rows(w, "s:incidents", () => PUBLIC_INCIDENTS.map((i) => ({ ...i })));

// ----- departments, tickets -----

const DEPARTMENTS: [string, string, string, string, boolean][] = [
  ["GENERAL", "Support client général", "General customer support", "Lun–ven 8 h–18 h (heure de Douala)", true],
  ["TECHNICAL", "Support technique", "Technical support", "Lun–ven 8 h–18 h (heure de Douala)", true],
  ["BILLING", "Facturation et paiements", "Billing and payments", "Lun–ven 8 h–17 h (heure de Douala)", false],
  ["LICENSING", "Licences et comptes", "Licensing and accounts", "Lun–ven 8 h–17 h (heure de Douala)", false],
  ["FUNCTIONAL", "Support fonctionnel construction", "Construction functional support", "Lun–ven 8 h–18 h (heure de Douala)", false],
  ["SECURITY", "Sécurité et confidentialité", "Security and privacy", "Signalement 24 h/24, traitement aux heures ouvrées", false],
  ["SUCCESS", "Réussite client et formation", "Customer success and training", "Sur rendez-vous", false],
  ["FEEDBACK", "Retours produit", "Product feedback", "Traitement asynchrone", false],
  ["ENTERPRISE", "Support entreprise", "Enterprise support", "Selon contrat", false],
  ["SALES", "Ventes et avant-vente", "Sales and pre-sales", "Lun–ven 8 h–17 h (heure de Douala)", false],
];

const isStaff = (sess: Session) => !!me(sess).platform_role;
const SUPPORT_ROLES = new Set(["platform_owner", "support_agent", "content_moderator"]);
const AGENT_ROLES = new Set(["platform_owner", "support_agent"]);

function staffOnly(c: Ctx, roles: Set<string> = SUPPORT_ROLES): Reply | null {
  const r = me(c.session!).platform_role;
  if (!r) return denied("PERMISSION_DENIED", "Support staff access is required.");
  if (!roles.has(r)) return denied("PERMISSION_DENIED", "Your platform role does not permit this operation.");
  return null;
}

let refSeq = 41;
const nextRef = () => `CEP-SUP-2026-${String((refSeq += 1)).padStart(6, "0")}`;

function ticket(over: Partial<Row> & { id: string }): Row {
  return {
    reference: nextRef(),
    subject: "",
    description: "",
    status: "OPEN",
    priority: "P3",
    department: "TECHNICAL",
    category_name: "",
    module: "",
    channel: "WEB",
    organization: ORG_SAWA,
    organization_name: "BTP Sawa SARL",
    project: null,
    requester_email: "",
    requester_name: "",
    shared_with_organization: false,
    assignee: null,
    assignee_name: "",
    created_at: ago(30),
    updated_at: ago(2),
    first_response_at: null,
    first_response_due: ahead(2),
    resolution_due: ahead(40),
    resolved_at: null,
    resolution_summary: "",
    satisfaction_rated: false,
    ...over,
  };
}

const tickets = (w: World) =>
  rows(w, "s:tickets", () => [
    ticket({ id: "t-1", reference: "CEP-SUP-2026-000031", subject: "Export PDF du rapport journalier vide", description: "Le PDF exporté ne contient aucune ligne.", status: "AWAITING_CUSTOMER", priority: "P2", requester_email: "cp@demo.cm", requester_name: "Chantal Mbarga", shared_with_organization: true, assignee: "u-sup", assignee_name: "Sandrine Pouth", module: "M4", first_response_at: ago(20), first_response_due: ago(22) }),
    ticket({ id: "t-2", reference: "CEP-SUP-2026-000032", subject: "Question sur ma fiche de paie", description: "Question personnelle.", status: "OPEN", priority: "P4", department: "GENERAL", requester_email: "cp@demo.cm", requester_name: "Chantal Mbarga", shared_with_organization: false, first_response_due: ago(1) }),
    ticket({ id: "t-3", reference: "CEP-SUP-2026-000033", subject: "Échec de paiement Mobile Money", description: "Paiement débité mais abonnement non renouvelé.", status: "RESOLVED", priority: "P1", department: "BILLING", requester_email: "cp@demo.cm", requester_name: "Chantal Mbarga", shared_with_organization: true, assignee: "u-sup", assignee_name: "Sandrine Pouth", resolved_at: ago(5), resolution_summary: "Abonnement renouvelé manuellement.", first_response_at: ago(28) }),
    ticket({ id: "t-4", reference: "CEP-SUP-2026-000034", subject: "Accès refusé au module BIM", description: "Message « fonction non disponible ».", status: "NEW", priority: "P3", requester_email: "ing@demo.cm", requester_name: "Inès Ngono", shared_with_organization: true, created_at: ago(1) }),
    ticket({ id: "t-5", reference: "CEP-SUP-2026-000035", subject: "Problème personnel de connexion", description: "Privé.", status: "OPEN", priority: "P3", department: "LICENSING", requester_email: "ing@demo.cm", requester_name: "Inès Ngono", shared_with_organization: false }),
    ticket({ id: "t-6", reference: "CEP-SUP-2026-000036", subject: "Synchronisation bloquée", description: "La file d'attente ne se vide pas.", status: "ESCALATED", priority: "P1", organization: "22222222-2222-4222-8222-222222222222", organization_name: "Immobilière du Wouri", requester_email: "x@wouri.cm", requester_name: "Paul Ndjock", assignee: "u-sa", assignee_name: "Samuel Biya", first_response_due: ago(3) }),
  ]);

const messages = (w: World) =>
  rows(w, "s:messages", () => [
    { id: "m-1", ticket: "t-1", author_name: "Chantal Mbarga", from_staff: false, body: "Le PDF exporté ne contient aucune ligne.", created_at: ago(30) },
    { id: "m-2", ticket: "t-1", author_name: "Sandrine Pouth", from_staff: true, body: "Pouvez-vous préciser la date du rapport ?", created_at: ago(20) },
    { id: "m-3", ticket: "t-3", author_name: "Sandrine Pouth", from_staff: true, body: "Votre abonnement est renouvelé.", created_at: ago(5) },
  ]);
const notes = (w: World) => rows(w, "s:notes", () => [{ id: "nt-1", ticket: "t-1", author_name: "Sandrine Pouth", body: "Reproduit sur la version 1.4.2.", created_at: ago(19) }]);
const history = (w: World) => rows(w, "s:history", () => [{ id: "h-1", ticket: "t-1", kind: "STATUS", from_status: "OPEN", to_status: "AWAITING_CUSTOMER", actor_name: "Sandrine Pouth", note: "", created_at: ago(20) }]);

const visibleToCustomer = (sess: Session, t: Row) => t.requester_email === sess.email;
const nameOf = (sess: Session) => `${me(sess).first_name} ${me(sess).last_name}`;

/** The ticket the caller may act on: staff see all, customers only their own. */
function ownTicket(c: Ctx): Row | null {
  const t = tickets(c.session!.world).find((x) => x.id === prm(c, "id"));
  if (!t) return null;
  return isStaff(c.session!) || visibleToCustomer(c.session!, t) ? t : null;
}
const notFound = () => err(404, "NOT_FOUND", "Ticket not found.");

function addEvent(w: World, t: Row, kind: string, to: string | null, actor: string, note = "") {
  history(w).push({ id: newId("h"), ticket: t.id, kind, from_status: t.status, to_status: to, actor_name: actor, note, created_at: nowIso() });
}

function overdue(t: Row) {
  const due = t.first_response_at ? t.resolution_due : t.first_response_due;
  return !!due && Date.parse(String(due)) < Date.now() && !CLOSED.includes(String(t.status));
}

// ----- chat, feedback, complaints, support access -----

const conversations = (w: World) =>
  rows(w, "s:conversations", () => [
    { id: "cv-1", status: "WAITING", department: "TECHNICAL", ticket_reference: null, created_at: ago(0.2), owner: "tec@demo.cm", customer_name: "Thierry Abena", last_message: "Bonjour, l'application se ferme au démarrage." },
  ]);
const chat = (w: World) => rows(w, "s:chat", () => [{ id: "cm-1", conversation: "cv-1", seq: 1, from_staff: false, author_name: "Thierry Abena", body: "Bonjour, l'application se ferme au démarrage.", created_at: ago(0.2) }]);
const feedbackRows = (w: World) =>
  rows(w, "s:feedback", () => [
    { id: "fb-1", type: "FEATURE_REQUEST", title: "Export Excel des métrés", description: "Pouvoir exporter les métrés en Excel.", module: "M2", status: "UNDER_REVIEW", organization_name: "BTP Sawa SARL", owner: "cp@demo.cm", created_at: ago(200) },
    { id: "fb-2", type: "BUG_REPORT", title: "Libellé tronqué dans le planning", description: "Le libellé des tâches est tronqué.", module: "M3", status: "SUBMITTED", organization_name: "Immobilière du Wouri", owner: "x@wouri.cm", created_at: ago(50) },
  ]);
const complaints = (w: World) => rows(w, "s:complaints", () => [{ id: "cp-1", reference: "CEP-SUP-2026-000040", type: "BILLING", subject: "Double prélèvement contesté", status: "OPEN", organization_name: "BTP Sawa SARL", created_at: ago(10) }]);
const access = (w: World) =>
  rows(w, "s:access", () => [
    { id: "ac-1", ticket: "t-1", ticket_reference: "CEP-SUP-2026-000031", organization: ORG_SAWA, agent_name: "Sandrine Pouth", reason: "Vérifier la configuration du rapport journalier.", scope: "READ_ONLY", duration_minutes: 60, status: "PENDING", expires_at: null, created_at: ago(1) },
  ]);

const orgAdmin = (sess: Session, org: string) => me(sess).memberships.some((m) => m.org === org && m.role === "AO");
const ownConversation = (c: Ctx) => conversations(c.session!.world).find((x) => x.id === prm(c, "id") && (x.owner === c.session!.email || isStaff(c.session!)));

function consoleTickets(c: Ctx): Row[] {
  const p = me(c.session!);
  const view = c.query.get("view") ?? "all";
  let list = tickets(c.session!.world);
  if (view === "mine") list = list.filter((t) => t.assignee === p.id);
  if (view === "unassigned") list = list.filter((t) => !t.assignee);
  if (view === "escalated") list = list.filter((t) => t.status === "ESCALATED");
  if (view === "overdue") list = list.filter(overdue);
  for (const k of ["status", "priority", "department"]) {
    const v = c.query.get(k);
    if (v) list = list.filter((t) => t[k] === v);
  }
  const q = (c.query.get("search") ?? "").toLowerCase();
  if (q) list = list.filter((t) => `${t.reference} ${t.subject} ${t.requester_name} ${t.organization_name}`.toLowerCase().includes(q));
  return list;
}

function staffTicket(c: Ctx, roles: Set<string> = SUPPORT_ROLES): Row | Reply {
  const deny = staffOnly(c, roles);
  if (deny) return deny;
  return tickets(c.session!.world).find((x) => x.id === prm(c, "id")) ?? notFound();
}
const isRow = (x: Row | Reply): x is Row => typeof (x as Row).id === "string";

const publicRoutes: Route[] = [
  route("GET", "/api/v1/support/knowledge-base/categories/", (c) => ok(KB_CATEGORIES.map(([slug]) => ({ slug, name: catName(slug, en(c)), description: "", article_count: published().filter((a) => a.category === slug).length }))), false),
  route(
    "GET",
    "/api/v1/support/knowledge-base/articles/",
    (c) => {
      const q = (c.query.get("search") ?? "").toLowerCase();
      const cat = c.query.get("category");
      const kind = c.query.get("kind");
      const list = published()
        .filter((a) => (!cat || a.category === cat) && (!kind || a.kind === kind))
        .filter((a) => !q || (en(c) ? a.en : a.fr).join(" ").toLowerCase().includes(q))
        .map((a) => summary(a, en(c)));
      return page(list, c.query);
    },
    false,
  ),
  route(
    "GET",
    "/api/v1/support/knowledge-base/articles/{slug}/",
    (c) => {
      const a = published().find((x) => x.slug === prm(c, "slug"));
      if (!a) return err(404, "NOT_FOUND", "Article not found.");
      return ok({ ...summary(a, en(c)), body: (en(c) ? a.en : a.fr)[2], video_url: null, modules: a.category === "sync" ? ["M3"] : [] });
    },
    false,
  ),
  route("POST", "/api/v1/support/knowledge-base/articles/{slug}/feedback/", (c) => (published().some((a) => a.slug === prm(c, "slug")) ? ok({ recorded: true }, 201) : err(404, "NOT_FOUND", "Article not found.")), false),
  route(
    "POST",
    "/api/v1/support/public-requests/",
    (c) => {
      if (s(c, "email") === "ratelimit@demo.cm") return err(429, "RATE_LIMIT_EXCEEDED", "Trop de demandes. Réessayez plus tard.");
      const missing: Record<string, string> = {};
      for (const k of ["name", "email", "message"]) if (!s(c, k).trim()) missing[k] = "Ce champ est obligatoire.";
      if (Object.keys(missing).length) return fieldErrors(missing);
      if (!["CONTACT", "SALES", "DEMO", "SECURITY"].includes(s(c, "kind"))) return fieldErrors({ kind: "Type de demande inconnu." });
      return ok({ reference: nextRef(), kind: s(c, "kind") }, 201);
    },
    false,
  ),
  route(
    "GET",
    "/api/v1/support/incidents/",
    (c) => {
      if (c.query.get("public") === "true" || !c.session) return ok(PUBLIC_INCIDENTS);
      return staffOnly(c) ?? ok(staffIncidents(c.session.world));
    },
    false,
  ),
];

const customerRoutes: Route[] = [
  route("GET", "/api/v1/support/departments/", (c) => ok(DEPARTMENTS.map(([code, fr, eng, hours, online]) => ({ code, name: en(c) ? eng : fr, hours, is_online: online })))),
  route("GET", "/api/v1/support/categories/", () =>
    ok([
      { id: "sc-1", name: "Connexion et compte", department: "LICENSING", parent: null },
      { id: "sc-2", name: "Erreur dans un module", department: "TECHNICAL", parent: null },
      { id: "sc-3", name: "Facture ou paiement", department: "BILLING", parent: null },
      { id: "sc-4", name: "Synchronisation", department: "TECHNICAL", parent: null },
    ]),
  ),
  route("GET", "/api/v1/support/tickets/", (c) => {
    const scope = c.query.get("scope");
    if (scope === "console") return staffOnly(c) ?? page(consoleTickets(c), c.query);
    const all = tickets(c.session!.world);
    if (scope === "organization") {
      const org = c.query.get("organization") ?? "";
      if (!orgAdmin(c.session!, org)) return denied("PERMISSION_DENIED", "Reserved to the organization administrator.");
      // What employees chose to share with their organization; private requests never.
      return page(all.filter((t) => t.organization === org && t.shared_with_organization === true), c.query);
    }
    const status = c.query.get("status");
    const org = c.query.get("organization");
    return page(all.filter((t) => visibleToCustomer(c.session!, t) && (!status || t.status === status) && (!org || t.organization === org)), c.query);
  }),
  route("POST", "/api/v1/support/tickets/", (c) => {
    const missing: Record<string, string> = {};
    if (!s(c, "subject").trim()) missing.subject = "Ce champ est obligatoire.";
    if (!s(c, "description").trim()) missing.description = "Ce champ est obligatoire.";
    if (Object.keys(missing).length) return fieldErrors(missing);
    const sess = c.session!;
    const org = typeof c.body.organization === "string" ? c.body.organization : null;
    const t = ticket({
      id: newId("t"),
      subject: s(c, "subject"),
      description: s(c, "description"),
      status: "NEW",
      // The urgency hint is recorded; staff set the final priority.
      priority: "P3",
      urgency: s(c, "urgency"),
      department: s(c, "department") || "GENERAL",
      module: s(c, "module"),
      organization: org,
      organization_name: sess.world.orgs.find((o) => o.id === org)?.name ?? "",
      project: c.body.project ?? null,
      requester_email: sess.email,
      requester_name: nameOf(sess),
      shared_with_organization: c.body.shared_with_organization === true,
      diagnostics: c.body.diagnostics ?? null,
      created_at: nowIso(),
      updated_at: nowIso(),
    });
    tickets(sess.world).unshift(t);
    messages(sess.world).push({ id: newId("m"), ticket: t.id, author_name: t.requester_name, from_staff: false, body: t.description, created_at: nowIso() });
    return ok(t, 201);
  }),
  route("GET", "/api/v1/support/tickets/{id}/", (c) => {
    const t = ownTicket(c);
    return t ? ok(t) : notFound();
  }),
  route("GET", "/api/v1/support/tickets/{id}/messages/", (c) => {
    const t = ownTicket(c);
    return t ? ok(messages(c.session!.world).filter((m) => m.ticket === t.id)) : notFound();
  }),
  route("POST", "/api/v1/support/tickets/{id}/messages/", (c) => {
    const t = ownTicket(c);
    if (!t) return notFound();
    if (!s(c, "body").trim()) return fieldErrors({ body: "Ce champ est obligatoire." });
    const staff = isStaff(c.session!);
    messages(c.session!.world).push({ id: newId("m"), ticket: t.id, author_name: nameOf(c.session!), from_staff: staff, body: s(c, "body"), created_at: nowIso() });
    if (!staff && t.status === "AWAITING_CUSTOMER") t.status = "IN_PROGRESS";
    if (staff && !t.first_response_at) t.first_response_at = nowIso();
    t.updated_at = nowIso();
    return ok({ recorded: true }, 201);
  }),
  route("POST", "/api/v1/support/tickets/{id}/reopen/", (c) => {
    const t = ownTicket(c);
    if (!t) return notFound();
    if (!["RESOLVED", "CLOSED"].includes(String(t.status))) return err(409, "INVALID_TRANSITION", "Only resolved requests can be reopened.");
    addEvent(c.session!.world, t, "STATUS", "REOPENED", nameOf(c.session!), s(c, "reason"));
    Object.assign(t, { status: "REOPENED", resolved_at: null });
    return ok(t);
  }),
  route("POST", "/api/v1/support/tickets/{id}/cancel/", (c) => {
    const t = ownTicket(c);
    if (!t) return notFound();
    if (!["NEW", "OPEN"].includes(String(t.status))) return err(409, "INVALID_TRANSITION", "This request can no longer be cancelled.");
    t.status = "CANCELLED";
    return ok(t);
  }),
  route("POST", "/api/v1/support/surveys/", (c) => {
    const t = tickets(c.session!.world).find((x) => x.id === c.body.ticket && visibleToCustomer(c.session!, x));
    if (!t) return notFound();
    if (t.satisfaction_rated) return err(409, "ALREADY_RATED", "This request was already rated.");
    const rating = Number(c.body.rating);
    if (!(rating >= 1 && rating <= 5)) return fieldErrors({ rating: "Note entre 1 et 5." });
    t.satisfaction_rated = true;
    rows(c.session!.world, "s:surveys", () => []).push({ id: newId("sv"), ticket: t.id, rating, resolved: c.body.resolved, more_help: c.body.more_help, effort: c.body.effort, comment: s(c, "comment") });
    return ok({ recorded: true }, 201);
  }),
  route("POST", "/api/v1/support/diagnostics/", (c) => {
    if (c.body.consent !== true) return fieldErrors({ consent: "Le consentement est requis." });
    const items = (c.body.items ?? {}) as Record<string, unknown>;
    // The API refuses anything that looks like a credential, whatever the client sent.
    if (Object.keys(items).some((k) => /password|token|cookie|card/i.test(k))) return fieldErrors({ items: "Élément interdit." });
    const id = newId("dg");
    rows(c.session!.world, "s:diagnostics", () => []).push({ id, items, created_at: nowIso() });
    return ok({ id }, 201);
  }),
  route("GET", "/api/v1/support/conversations/availability/", (c) => {
    const d = DEPARTMENTS.find((x) => x[0] === (c.query.get("department") || "GENERAL"));
    return ok({ online: d?.[4] ?? false, hours: d?.[3] ?? "" });
  }),
  route("GET", "/api/v1/support/conversations/", (c) => staffOnly(c, AGENT_ROLES) ?? page(conversations(c.session!.world), c.query)),
  route("POST", "/api/v1/support/conversations/", (c) => {
    const w = c.session!.world;
    if (!s(c, "message").trim()) return fieldErrors({ body: "Ce champ est obligatoire." });
    const dep = s(c, "department") || "GENERAL";
    const online = DEPARTMENTS.find((d) => d[0] === dep)?.[4] ?? false;
    const id = newId("cv");
    // No agent online: the message becomes a ticket and the customer gets its reference.
    const conv: Row = { id, status: online ? "ACTIVE" : "CONVERTED", department: dep, ticket_reference: online ? null : nextRef(), created_at: nowIso(), owner: c.session!.email, customer_name: nameOf(c.session!), last_message: s(c, "message") };
    conversations(w).unshift(conv);
    chat(w).push({ id: newId("cm"), conversation: id, seq: 1, from_staff: false, author_name: nameOf(c.session!), body: s(c, "message"), created_at: nowIso() });
    if (online) chat(w).push({ id: newId("cm"), conversation: id, seq: 2, from_staff: true, author_name: "Sandrine Pouth", body: "Bonjour, je regarde votre demande.", created_at: nowIso() });
    return ok(conv, 201);
  }),
  route("GET", "/api/v1/support/conversations/{id}/", (c) => {
    const conv = ownConversation(c);
    return conv ? ok(conv) : err(404, "NOT_FOUND", "Conversation not found.");
  }),
  route("GET", "/api/v1/support/conversations/{id}/messages/", (c) => {
    const conv = ownConversation(c);
    if (!conv) return err(404, "NOT_FOUND", "Conversation not found.");
    const after = Number(c.query.get("after") ?? 0);
    return ok(chat(c.session!.world).filter((m) => m.conversation === conv.id && Number(m.seq) > after));
  }),
  route("POST", "/api/v1/support/conversations/{id}/messages/", (c) => {
    const w = c.session!.world;
    const conv = ownConversation(c);
    if (!conv) return err(404, "NOT_FOUND", "Conversation not found.");
    if (conv.status === "ENDED" || conv.status === "CONVERTED") return err(409, "CONVERSATION_CLOSED", "This conversation is closed.");
    const seq = chat(w).filter((m) => m.conversation === conv.id).length + 1;
    chat(w).push({ id: newId("cm"), conversation: conv.id, seq, from_staff: isStaff(c.session!), author_name: nameOf(c.session!), body: s(c, "body"), created_at: nowIso() });
    return ok({ seq }, 201);
  }),
  route("GET", "/api/v1/support/feedback/", (c) => {
    if (c.query.get("scope") === "console") {
      const deny = staffOnly(c);
      if (deny) return deny;
      let list = feedbackRows(c.session!.world);
      for (const k of ["type", "status"]) {
        const v = c.query.get(k);
        if (v) list = list.filter((f) => f[k] === v);
      }
      return page(list, c.query);
    }
    return page(feedbackRows(c.session!.world).filter((f) => f.owner === c.session!.email), c.query);
  }),
  route("POST", "/api/v1/support/feedback/", (c) => {
    if (!s(c, "title").trim()) return fieldErrors({ title: "Ce champ est obligatoire." });
    const row: Row = { id: newId("fb"), type: s(c, "type") || "OTHER", title: s(c, "title"), description: s(c, "description"), module: s(c, "module"), status: "SUBMITTED", organization_name: "", owner: c.session!.email, created_at: nowIso() };
    feedbackRows(c.session!.world).unshift(row);
    return ok(row, 201);
  }),
  route("GET", "/api/v1/support/access-requests/", (c) => {
    const org = c.query.get("organization") ?? "";
    if (!orgAdmin(c.session!, org)) return denied("PERMISSION_DENIED", "Reserved to the organization administrator.");
    return ok(access(c.session!.world).filter((a) => a.organization === org));
  }),
  route("POST", "/api/v1/support/access-requests/{id}/{decision}/", (c) => {
    const a = access(c.session!.world).find((x) => x.id === prm(c, "id"));
    if (!a) return err(404, "NOT_FOUND", "Request not found.");
    if (!orgAdmin(c.session!, String(a.organization))) return denied("PERMISSION_DENIED", "Reserved to the organization administrator.");
    const d = prm(c, "decision");
    if (d === "approve" && a.status === "PENDING") Object.assign(a, { status: "APPROVED", expires_at: ahead(Number(a.duration_minutes) / 60) });
    else if (d === "deny" && a.status === "PENDING") a.status = "DENIED";
    else if (d === "revoke" && a.status === "APPROVED") a.status = "REVOKED";
    else return err(409, "INVALID_TRANSITION", "This decision is not possible now.");
    return ok(a);
  }),
];

const consoleRoutes: Route[] = [
  route("POST", "/api/v1/support/access-requests/", (c) => {
    const deny = staffOnly(c, AGENT_ROLES);
    if (deny) return deny;
    const t = tickets(c.session!.world).find((x) => x.id === c.body.ticket);
    if (!t) return notFound();
    const row: Row = { id: newId("ac"), ticket: t.id, ticket_reference: t.reference, organization: t.organization, agent_name: nameOf(c.session!), reason: s(c, "reason"), scope: "READ_ONLY", duration_minutes: Number(c.body.duration_minutes) || 60, status: "PENDING", expires_at: null, created_at: nowIso() };
    access(c.session!.world).unshift(row);
    return ok(row, 201);
  }),
  route("GET", "/api/v1/support/tickets/{id}/notes/", (c) => staffOnly(c) ?? ok(notes(c.session!.world).filter((n) => n.ticket === prm(c, "id")))),
  route("POST", "/api/v1/support/tickets/{id}/notes/", (c) => {
    const t = staffTicket(c, AGENT_ROLES);
    if (!isRow(t)) return t;
    if (!s(c, "body").trim()) return fieldErrors({ body: "Ce champ est obligatoire." });
    notes(c.session!.world).push({ id: newId("nt"), ticket: t.id, author_name: nameOf(c.session!), body: s(c, "body"), created_at: nowIso() });
    return ok({ recorded: true }, 201);
  }),
  route("GET", "/api/v1/support/tickets/{id}/history/", (c) => staffOnly(c) ?? ok(history(c.session!.world).filter((h) => h.ticket === prm(c, "id")))),
  route("GET", "/api/v1/support/tickets/{id}/customer/", (c) => {
    const t = staffTicket(c);
    if (!isRow(t)) return t;
    const org = c.session!.world.orgs.find((o) => o.id === t.organization);
    return ok({
      name: t.requester_name,
      email: t.requester_email,
      phone: "+237 6•• •• •• 12",
      language: "fr",
      organization_name: t.organization_name,
      role: "Chef de projet",
      subscription_status: org?.status ?? "",
      plan_name: org?.planName ?? "",
      support_tier: "Prioritaire",
      account_status: "ACTIVE",
      device_count: 2,
      previous_tickets: tickets(c.session!.world).filter((x) => x.requester_email === t.requester_email).length,
      open_incidents: 0,
      // A field the web must never display (field-level limits are enforced client-side too).
      password_hash: "pbkdf2_sha256$must-never-be-shown",
    });
  }),
  route("POST", "/api/v1/support/tickets/{id}/transition/", (c) => {
    const t = staffTicket(c, AGENT_ROLES);
    if (!isRow(t)) return t;
    const to = s(c, "status");
    addEvent(c.session!.world, t, "STATUS", to, nameOf(c.session!), s(c, "note"));
    t.status = to;
    if (to === "RESOLVED") Object.assign(t, { resolved_at: nowIso(), resolution_summary: s(c, "note") });
    t.updated_at = nowIso();
    return ok(t);
  }),
  route("POST", "/api/v1/support/tickets/{id}/priority/", (c) => {
    const t = staffTicket(c, AGENT_ROLES);
    if (!isRow(t)) return t;
    addEvent(c.session!.world, t, "PRIORITY", null, nameOf(c.session!), `${t.priority} → ${s(c, "priority")}`);
    t.priority = s(c, "priority");
    return ok(t);
  }),
  route("POST", "/api/v1/support/tickets/{id}/assign/", (c) => {
    const t = staffTicket(c, AGENT_ROLES);
    if (!isRow(t)) return t;
    const agent = c.session!.world.people.find((p) => p.id === s(c, "agent") && p.platform_role);
    if (!agent) return err(404, "NOT_FOUND", "Agent not found.");
    Object.assign(t, { assignee: agent.id, assignee_name: `${agent.first_name} ${agent.last_name}`, status: t.status === "NEW" || t.status === "OPEN" ? "ASSIGNED" : t.status });
    addEvent(c.session!.world, t, "ASSIGNMENT", null, nameOf(c.session!), String(t.assignee_name));
    return ok(t);
  }),
  route("POST", "/api/v1/support/tickets/{id}/escalate/", (c) => {
    const t = staffTicket(c, AGENT_ROLES);
    if (!isRow(t)) return t;
    addEvent(c.session!.world, t, `ESCALATION_${s(c, "type")}`, "ESCALATED", nameOf(c.session!), s(c, "reason"));
    t.status = "ESCALATED";
    return ok(t);
  }),
  route("GET", "/api/v1/support/agents/", (c) =>
    staffOnly(c) ??
    ok(
      c.session!.world.people
        .filter((p) => p.platform_role === "support_agent" || p.platform_role === "platform_owner")
        .map((p) => ({
          id: p.id,
          name: `${p.first_name} ${p.last_name}`,
          email: p.email,
          departments: p.platform_role === "support_agent" ? ["GENERAL", "TECHNICAL", "BILLING"] : ["ENTERPRISE"],
          groups: p.platform_role === "support_agent" ? ["SUPPORT_AGENT"] : ["SUPPORT_SUPERVISOR"],
          is_online: p.platform_role === "support_agent",
          open_tickets: tickets(c.session!.world).filter((t) => t.assignee === p.id && !CLOSED.includes(String(t.status))).length,
        })),
    ),
  ),
  route("GET", "/api/v1/support/sla-policies/", (c) =>
    staffOnly(c) ??
    ok([
      { id: "sla-1", name: "Standard — P1", support_tier: "Standard", priority: "P1", first_response_minutes: 240, resolution_minutes: null, business_hours_only: true },
      { id: "sla-2", name: "Prioritaire — P1", support_tier: "Prioritaire", priority: "P1", first_response_minutes: 60, resolution_minutes: null, business_hours_only: false },
    ]),
  ),
  route("GET", "/api/v1/support/canned-responses/", (c) => staffOnly(c) ?? ok([{ id: "cr-1", title: "Demande de précisions", language: "fr", body: "Pouvez-vous préciser l'écran et l'heure du problème ?", department: "TECHNICAL" }])),
  route("GET", "/api/v1/support/knowledge-base/admin/articles/", (c) => {
    const deny = staffOnly(c);
    if (deny) return deny;
    const status = c.query.get("status");
    return page(kbAdmin(c.session!.world).filter((a) => !status || a.status === status), c.query);
  }),
  route("POST", "/api/v1/support/knowledge-base/admin/articles/{slug}/status/", (c) => {
    const deny = staffOnly(c);
    if (deny) return deny;
    const a = kbAdmin(c.session!.world).find((x) => x.slug === prm(c, "slug"));
    if (!a) return err(404, "NOT_FOUND", "Article not found.");
    a.status = s(c, "status");
    return ok(a);
  }),
  route("POST", "/api/v1/support/feedback/{id}/status/", (c) => {
    const deny = staffOnly(c);
    if (deny) return deny;
    const f = feedbackRows(c.session!.world).find((x) => x.id === prm(c, "id"));
    if (!f) return err(404, "NOT_FOUND", "Feedback not found.");
    f.status = s(c, "status");
    return ok(f);
  }),
  route("GET", "/api/v1/support/complaints/", (c) => staffOnly(c, AGENT_ROLES) ?? page(complaints(c.session!.world), c.query)),
  route("POST", "/api/v1/support/incidents/", (c) => {
    const deny = staffOnly(c, AGENT_ROLES);
    if (deny) return deny;
    const row: Row = { id: newId("inc"), title: s(c, "title"), status: s(c, "status"), components: c.body.components ?? [], message: s(c, "message"), started_at: nowIso(), resolved_at: null, scheduled_for: null };
    staffIncidents(c.session!.world).unshift(row);
    return ok(row, 201);
  }),
  route("PATCH", "/api/v1/support/incidents/{id}/", (c) => {
    const deny = staffOnly(c, AGENT_ROLES);
    if (deny) return deny;
    const i = staffIncidents(c.session!.world).find((x) => x.id === prm(c, "id"));
    if (!i) return err(404, "NOT_FOUND", "Incident not found.");
    Object.assign(i, { title: s(c, "title") || i.title, status: s(c, "status") || i.status, message: s(c, "message") || i.message, components: c.body.components ?? i.components });
    if (i.status === "RESOLVED") i.resolved_at = nowIso();
    return ok(i);
  }),
  route("GET", "/api/v1/support/customer-success/accounts/", (c) =>
    staffOnly(c, AGENT_ROLES) ??
    page(
      c.session!.world.orgs.map((o) => ({
        organization: o.id,
        organization_name: o.name,
        plan_name: o.planName,
        health_status: o.readOnly ? "AT_RISK" : "UNKNOWN",
        onboarding_progress: null,
        open_tickets: tickets(c.session!.world).filter((t) => t.organization === o.id && !CLOSED.includes(String(t.status))).length,
        last_contact_at: null,
      })),
      c.query,
    ),
  ),
  route("GET", "/api/v1/support/analytics/overview/", (c) => {
    const deny = staffOnly(c, AGENT_ROLES);
    if (deny) return deny;
    const all = tickets(c.session!.world);
    const open = all.filter((t) => !CLOSED.includes(String(t.status)));
    // Metrics the backend cannot compute yet come back as null: the web shows "not available".
    return ok([
      { key: "open_tickets", value: open.length, unit: "count" },
      { key: "unassigned_tickets", value: open.filter((t) => !t.assignee).length, unit: "count" },
      { key: "escalated_tickets", value: all.filter((t) => t.status === "ESCALATED").length, unit: "count" },
      { key: "overdue_tickets", value: all.filter(overdue).length, unit: "count" },
      { key: "first_response_median", value: null, unit: "minutes" },
      { key: "csat_average", value: null, unit: "score" },
    ]);
  }),
];

export const supportRoutes: Route[] = [...publicRoutes, ...customerRoutes, ...consoleRoutes];
