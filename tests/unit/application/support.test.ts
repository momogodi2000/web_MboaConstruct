import { describe, expect, it } from "vitest";
import { buildContainer } from "@/di/container";
import { type NewTicket, type PublicRequest } from "@/domain/support/types";
import { createApiClient } from "@/infrastructure/api/client";
import { mockFetch } from "../mock-fetch";

const SAWA = "11111111-1111-4111-8111-111111111111";

function container(email: string) {
  const f = mockFetch(email);
  return { c: buildContainer(createApiClient({ baseUrl: "http://api", fetch: f.impl })), f };
}

const request = (over: Partial<PublicRequest> = {}): PublicRequest => ({
  kind: "DEMO",
  name: " Awa Ndiaye ",
  email: " awa@example.cm ",
  phone: "",
  company: " Bâtir SA ",
  country: "SN",
  message: " Démonstration du suivi de chantier. ",
  preferredDate: "2026-12-15",
  consent: true,
  website: "",
  ...over,
});

const newTicket = (over: Partial<NewTicket> = {}): NewTicket => ({
  subject: " Export PDF vide ",
  description: " Le PDF ne contient aucune ligne. ",
  department: "TECHNICAL",
  categoryId: "sc-2",
  module: "M4",
  urgency: "P2",
  organizationId: SAWA,
  projectId: null,
  shareWithOrganization: false,
  diagnosticsId: null,
  ...over,
});

describe("help center use cases (anonymous)", () => {
  it("browses categories, articles, one article and votes", async () => {
    const { c, f } = container("cp@demo.cm");
    const cats = await c.helpCenter.categories();
    expect(cats.length).toBeGreaterThan(10);
    const all = await c.helpCenter.articles(1, { search: "  ", category: "" });
    expect(all.items.every((a) => a.slug !== "brouillon-nouvelle-facturation")).toBe(true);
    expect(f.calls.at(-1)?.path).toBe("/api/v1/support/knowledge-base/articles/");
    const faq = await c.helpCenter.articles(1, { kind: "FAQ" });
    expect(faq.items.every((a) => a.kind === "FAQ")).toBe(true);
    const a = await c.helpCenter.article("synchronisation-hors-ligne");
    expect(a).toMatchObject({ slug: "synchronisation-hors-ligne", modules: ["M3"], videoUrl: null });
    expect(a.body.length).toBeGreaterThan(10);
    await c.helpCenter.vote(a.slug, true);
    expect(f.calls.at(-1)?.body).toEqual({ helpful: true });
    await expect(c.helpCenter.article("brouillon-nouvelle-facturation")).rejects.toMatchObject({ kind: "not_found" });
    const incidents = await c.helpCenter.incidents();
    expect(incidents.some((i) => i.status === "SCHEDULED")).toBe(true);
  });

  it("validates, trims and submits public requests; the honeypot sends nothing", async () => {
    const { c, f } = container("cp@demo.cm");
    await expect(c.helpCenter.submit(request({ company: "" }))).rejects.toMatchObject({ kind: "validation" });
    const before = f.calls.length;
    expect(await c.helpCenter.submit(request({ website: "http://spam.example" }))).toEqual({ reference: null });
    expect(f.calls.length).toBe(before);
    const sent = await c.helpCenter.submit(request());
    expect(sent.reference).toMatch(/^CEP-SUP-2026-\d{6}$/);
    expect(f.calls.at(-1)?.body).toMatchObject({ kind: "DEMO", name: "Awa Ndiaye", email: "awa@example.cm", company: "Bâtir SA", preferred_date: "2026-12-15" });
    expect(f.calls.at(-1)?.body).not.toHaveProperty("website");
    await expect(c.helpCenter.submit(request({ email: "ratelimit@demo.cm" }))).rejects.toMatchObject({ status: 429 });
  });
});

describe("customer support use cases", () => {
  it("lists only the caller's requests, opens one and replies", async () => {
    const { c, f } = container("cp@demo.cm");
    const mine = await c.support.myTickets(1);
    expect(mine.items.map((t) => t.id).sort()).toEqual(["t-1", "t-2", "t-3"]);
    expect((await c.support.myTickets(1, "RESOLVED")).items.map((t) => t.id)).toEqual(["t-3"]);
    const t1 = await c.support.ticket("t-1");
    expect(t1).toMatchObject({ reference: "CEP-SUP-2026-000031", status: "AWAITING_CUSTOMER", sharedWithOrganization: true, assigneeName: "Sandrine Pouth" });
    await expect(c.support.ticket("t-4")).rejects.toMatchObject({ kind: "not_found" });
    await expect(c.support.reply("t-1", "mot de passe: azerty")).rejects.toMatchObject({ kind: "validation" });
    await c.support.reply("t-1", "  Voici la capture.  ");
    expect(f.calls.at(-1)?.body).toEqual({ body: "Voici la capture." });
    expect((await c.support.ticket("t-1")).status).toBe("IN_PROGRESS");
    const msgs = await c.support.messages("t-1");
    expect(msgs.at(-1)).toMatchObject({ body: "Voici la capture.", fromStaff: false });
  });

  it("creates a request with the urgency as a hint and the sharing choice", async () => {
    const { c, f } = container("cp@demo.cm");
    await expect(c.support.create(newTicket({ subject: "" }))).rejects.toMatchObject({ kind: "validation" });
    const created = await c.support.create(newTicket({ shareWithOrganization: true, diagnosticsId: "dg-1" }));
    expect(created).toMatchObject({ subject: "Export PDF vide", status: "NEW", priority: "P3", sharedWithOrganization: true, organizationId: SAWA });
    expect(f.calls.at(-1)?.body).toMatchObject({ subject: "Export PDF vide", description: "Le PDF ne contient aucune ligne.", urgency: "P2", category: "sc-2", shared_with_organization: true, diagnostics: "dg-1" });
    expect((await c.support.departments()).find((d) => d.code === "TECHNICAL")).toMatchObject({ isOnline: true });
    expect((await c.support.categories()).map((x) => x.id)).toContain("sc-2");
  });

  it("reopens, cancels and rates within the rules", async () => {
    const { c } = container("cp@demo.cm");
    await expect(c.support.reopen("t-3", " ")).rejects.toMatchObject({ kind: "validation" });
    await expect(c.support.rate("t-3", { rating: 9 as 5 })).rejects.toMatchObject({ kind: "validation" });
    await c.support.rate("t-3", { rating: 4, resolved: true, moreHelp: false, effort: 2, comment: "" });
    await expect(c.support.rate("t-3", { rating: 5, resolved: true, moreHelp: false, effort: null, comment: "" })).rejects.toMatchObject({ code: "ALREADY_RATED" });
    expect(await c.support.reopen("t-3", "Le problème revient")).toMatchObject({ status: "REOPENED" });
    expect(await c.support.cancel("t-2")).toMatchObject({ status: "CANCELLED" });
    await expect(c.support.cancel("t-1")).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
  });

  it("sends consented diagnostics and chats (offline department → ticket)", async () => {
    const { c, f } = container("cp@demo.cm");
    expect((await c.support.sendDiagnostics({ browser: "Chrome" })).id).toMatch(/^dg/);
    expect(f.calls.at(-1)?.body).toEqual({ consent: true, items: { browser: "Chrome" } });
    expect(await c.support.availability("BILLING")).toMatchObject({ online: false });
    await expect(c.support.startChat("TECHNICAL", "")).rejects.toMatchObject({ kind: "validation" });
    const live = await c.support.startChat("TECHNICAL", " Bonjour ");
    expect(live).toMatchObject({ status: "ACTIVE", ticketReference: null });
    expect((await c.support.chatMessages(live.id, 0)).map((m) => m.seq)).toEqual([1, 2]);
    await c.support.sendChat(live.id, "Merci");
    expect((await c.support.chatMessages(live.id, 2)).map((m) => m.body)).toEqual(["Merci"]);
    await expect(c.support.sendChat(live.id, "")).rejects.toMatchObject({ kind: "validation" });
    expect((await c.support.conversation(live.id)).status).toBe("ACTIVE");
    const converted = await c.support.startChat("BILLING", "Facture en double");
    expect(converted.status).toBe("CONVERTED");
    expect(converted.ticketReference).toMatch(/^CEP-SUP-/);
  });

  it("submits and lists feedback", async () => {
    const { c } = container("cp@demo.cm");
    await expect(c.support.submitFeedback({ type: "IMPROVEMENT", title: " ", description: "x", module: "" })).rejects.toMatchObject({ kind: "validation" });
    await c.support.submitFeedback({ type: "IMPROVEMENT", title: " Filtre par lot ", description: " Pouvoir filtrer. ", module: "M3" });
    const list = await c.support.feedback(1);
    expect(list.items.map((x) => x.title)).toEqual(["Filtre par lot", "Export Excel des métrés"]);
  });

  it("org admin: shared requests only, and support-access decisions", async () => {
    const { c } = container("ao@demo.cm");
    const shared = await c.support.organizationTickets(SAWA, 1);
    expect(shared.items.map((t) => t.id).sort()).toEqual(["t-1", "t-3", "t-4"]);
    expect(shared.items.every((t) => t.sharedWithOrganization)).toBe(true);
    const [req] = await c.support.accessRequests(SAWA);
    expect(req).toMatchObject({ id: "ac-1", status: "PENDING", durationMinutes: 60 });
    expect(await c.support.decideAccess("ac-1", "approve")).toMatchObject({ status: "APPROVED" });
    expect(await c.support.decideAccess("ac-1", "revoke")).toMatchObject({ status: "REVOKED" });
    await expect(c.support.decideAccess("ac-1", "approve")).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
    const { c: employee } = container("ing@demo.cm");
    await expect(employee.support.organizationTickets(SAWA, 1)).rejects.toMatchObject({ kind: "denied" });
  });
});

describe("support console use cases", () => {
  it("filters tickets by view and reads the workspace data with field limits", async () => {
    const { c, f } = container("sup@demo.cm");
    expect((await c.supportConsole.tickets({ view: "all" }, 1)).count).toBe(6);
    expect((await c.supportConsole.tickets({ view: "escalated" }, 1)).items.map((t) => t.id)).toEqual(["t-6"]);
    expect((await c.supportConsole.tickets({ view: "unassigned", search: "  bim " }, 1)).items.map((t) => t.id)).toEqual(["t-4"]);
    expect(f.calls.at(-1)?.path).toBe("/api/v1/support/tickets/");
    const t = await c.supportConsole.ticket("t-1");
    expect((await c.supportConsole.notes("t-1"))[0]).toMatchObject({ body: "Reproduit sur la version 1.4.2." });
    expect((await c.supportConsole.history("t-1"))[0]).toMatchObject({ toStatus: "AWAITING_CUSTOMER" });
    expect((await c.supportConsole.messages(t.id)).length).toBeGreaterThan(0);
    const profile = await c.supportConsole.customer("t-1");
    expect(profile).toMatchObject({ name: "Chantal Mbarga", supportTier: "Prioritaire", deviceCount: 2 });
    expect(JSON.stringify(profile)).not.toContain("pbkdf2");
  });

  it("enforces transitions, notes and priority before calling the API", async () => {
    const { c } = container("sup@demo.cm");
    const t4 = await c.supportConsole.ticket("t-4");
    await expect(c.supportConsole.transition(t4, "RESOLVED", "x")).rejects.toMatchObject({ kind: "validation" });
    await expect(c.supportConsole.transition(t4, "CANCELLED", " ")).rejects.toMatchObject({ kind: "validation" });
    expect(await c.supportConsole.transition(t4, "OPEN", "")).toMatchObject({ status: "OPEN" });
    await expect(c.supportConsole.setPriority("t-4", "P0" as "P1")).rejects.toMatchObject({ kind: "validation" });
    expect(await c.supportConsole.setPriority("t-4", "P1")).toMatchObject({ priority: "P1" });
    expect(await c.supportConsole.assign("t-4", "u-sup")).toMatchObject({ status: "ASSIGNED", assigneeName: "Sandrine Pouth" });
    await expect(c.supportConsole.escalate("t-4", "NOPE" as "AGENT", "r")).rejects.toMatchObject({ kind: "validation" });
    await expect(c.supportConsole.escalate("t-4", "ENGINEERING", " ")).rejects.toMatchObject({ kind: "validation" });
    expect(await c.supportConsole.escalate("t-4", "ENGINEERING", "Bug reproductible")).toMatchObject({ status: "ESCALATED" });
    await expect(c.supportConsole.reply("t-4", "")).rejects.toMatchObject({ kind: "validation" });
    await c.supportConsole.reply("t-4", "Nous regardons.");
    await expect(c.supportConsole.addNote("t-4", "")).rejects.toMatchObject({ kind: "validation" });
    await c.supportConsole.addNote("t-4", "Lié à la licence BIM.");
    expect((await c.supportConsole.notes("t-4")).map((n) => n.body)).toEqual(["Lié à la licence BIM."]);
  });

  it("requests read-only access within 1–240 minutes", async () => {
    const { c, f } = container("sup@demo.cm");
    await expect(c.supportConsole.requestAccess("t-1", "", 60)).rejects.toMatchObject({ kind: "validation" });
    await expect(c.supportConsole.requestAccess("t-1", "Vérifier", 0)).rejects.toMatchObject({ kind: "validation" });
    await expect(c.supportConsole.requestAccess("t-1", "Vérifier", 241)).rejects.toMatchObject({ kind: "validation" });
    expect(await c.supportConsole.requestAccess("t-1", " Vérifier le rapport ", 30)).toMatchObject({ status: "PENDING", durationMinutes: 30 });
    expect(f.calls.at(-1)?.body).toEqual({ ticket: "t-1", reason: "Vérifier le rapport", scope: "READ_ONLY", duration_minutes: 30 });
  });

  it("reads the support reference data and runs the knowledge base, feedback and incidents", async () => {
    const { c } = container("sup@demo.cm");
    expect((await c.supportConsole.conversations(1)).items[0]).toMatchObject({ id: "cv-1", status: "WAITING" });
    expect((await c.supportConsole.departments()).length).toBe(10);
    expect((await c.supportConsole.agents()).find((a) => a.id === "u-sup")).toMatchObject({ isOnline: true, groups: ["SUPPORT_AGENT"] });
    expect((await c.supportConsole.slaPolicies())[1]).toMatchObject({ firstResponseMinutes: 60, resolutionMinutes: null, businessHoursOnly: false });
    expect((await c.supportConsole.cannedResponses())[0]).toMatchObject({ id: "cr-1" });
    const drafts = await c.supportConsole.articles(1, "DRAFT");
    expect(drafts.items.map((a) => a.slug)).toEqual(["brouillon-nouvelle-facturation"]);
    expect(await c.supportConsole.setArticleStatus("brouillon-nouvelle-facturation", "REVIEW")).toMatchObject({ status: "REVIEW" });
    expect((await c.supportConsole.feedback(1, { type: "BUG_REPORT" })).items.map((x) => x.id)).toEqual(["fb-2"]);
    await expect(c.supportConsole.setFeedbackStatus("fb-2", "MAYBE" as "PLANNED")).rejects.toMatchObject({ kind: "validation" });
    expect(await c.supportConsole.setFeedbackStatus("fb-2", "PLANNED")).toMatchObject({ status: "PLANNED" });
    expect((await c.supportConsole.complaints(1)).items[0]).toMatchObject({ type: "BILLING" });
    await expect(c.supportConsole.saveIncident({ title: "", status: "INVESTIGATING", components: [], message: "" })).rejects.toMatchObject({ kind: "validation" });
    const inc = await c.supportConsole.saveIncident({ title: " Lenteurs API ", status: "INVESTIGATING", components: ["API"], message: " Analyse en cours. " });
    expect(inc).toMatchObject({ title: "Lenteurs API", status: "INVESTIGATING" });
    expect(await c.supportConsole.saveIncident({ id: inc.id, title: inc.title, status: "RESOLVED", components: ["API"], message: "Résolu." })).toMatchObject({ status: "RESOLVED" });
    expect((await c.supportConsole.incidents()).some((i) => i.id === inc.id)).toBe(true);
    expect((await c.supportConsole.successAccounts(1)).items.length).toBeGreaterThan(0);
    const metrics = await c.supportConsole.metrics();
    expect(metrics.find((m) => m.key === "csat_average")).toMatchObject({ value: null });
    expect(metrics.find((m) => m.key === "open_tickets")?.value).toBeGreaterThan(0);
  });

  it("customers are refused by the console API", async () => {
    const { c } = container("cp@demo.cm");
    await expect(c.supportConsole.tickets({ view: "all" }, 1)).rejects.toMatchObject({ kind: "denied" });
  });
});
