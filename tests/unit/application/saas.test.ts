import { describe, expect, it } from "vitest";
import { seed } from "../../e2e/mock-api/world.ts";
import { setup } from "../harness";

const ORG = "11111111-1111-4111-8111-111111111111";

describe("Super Admin CRM (planned)", () => {
  it("lists, creates and moves prospects; consent is recorded only when given", async () => {
    const h = setup({ email: "sales@demo.cm" });
    const first = await h.container.saas.leads(1);
    expect(first.items.map((l) => l.company)).toEqual(["Dakar Bâtiment SA", "Groupe Ndjock BTP", "BTP Sawa SARL"]);
    expect((await h.container.saas.leads(1, "DEMO")).items.map((l) => l.company)).toEqual(["Groupe Ndjock BTP"]);
    const before = h.calls.length;
    await expect(h.container.saas.createLead({ company: "", contactName: "", email: "", phone: "", country: "", source: "", marketingConsent: false, notes: "" })).rejects.toMatchObject({ kind: "validation" });
    expect(h.calls.length).toBe(before);
    const l = await h.container.saas.createLead({ company: " Lomé Construction ", contactName: "Kossi Amegah", email: " K.Amegah@lomecons.tg ", phone: "", country: "tg", source: "Recommandation", marketingConsent: false, notes: "" });
    expect(l).toMatchObject({ company: "Lomé Construction", email: "k.amegah@lomecons.tg", country: "TG", stage: "NEW", marketingConsent: false, consentRecordedAt: null });
    await expect(h.container.saas.moveLead(l, "WON", "")).rejects.toMatchObject({ fieldErrors: [{ field: "stage" }] });
    await expect(h.container.saas.moveLead(l, "LOST", "non")).rejects.toMatchObject({ fieldErrors: [{ field: "note" }] });
    const moved = await h.container.saas.moveLead(l, "CONTACTED", "Premier appel");
    expect(moved).toMatchObject({ stage: "CONTACTED", version: 2 });
    expect(h.calls.at(-1)!.body).toEqual({ stage: "CONTACTED", note: "Premier appel", version: 1 });
    await expect(h.container.saas.moveLead(l, "CONTACTED", "")).rejects.toMatchObject({ status: 409 });
  });

  it("is refused to sub-roles outside sales", async () => {
    const h = setup({ email: "sup@demo.cm" });
    await expect(h.container.saas.leads(1)).rejects.toMatchObject({ status: 403 });
  });
});

describe("financial metrics and feature flags (planned)", () => {
  it("reads the server's figures for the period", async () => {
    const h = setup({ email: "fm@demo.cm" });
    const m = await h.container.saas.metrics("90d");
    expect(m).toMatchObject({ period: "90d", currency: "XAF", mrr: { amount: "18450000.00", currency: "XAF" }, activeSubscriptions: 212, churnRate: "2.4" });
    expect(m.byPlan.map((p) => p.key)).toEqual(["PLAN_ESSENTIEL", "PLAN_PROFESSIONNEL", "PLAN_ENTREPRISE"]);
    expect(h.calls.at(-1)!.search).toBe("?period=90d");
    await expect(setup({ email: "sales@demo.cm" }).container.saas.metrics()).rejects.toMatchObject({ status: 403 });
  });

  it("changes release stages with the record version; the kill switch needs a reason", async () => {
    const h = setup({ email: "rm@demo.cm" });
    const [bim, inbox] = await h.container.saas.flags();
    expect(bim).toMatchObject({ key: "bim-viewer-v2", stage: "PROGRESSIVE", rolloutPercent: 25 });
    await expect(h.container.saas.changeFlag(bim!, { stage: "KILLED", rolloutPercent: "", organizationIds: [], reason: "" })).rejects.toMatchObject({ fieldErrors: [{ field: "reason" }] });
    const up = await h.container.saas.changeFlag(bim!, { stage: "PROGRESSIVE", rolloutPercent: " 50 ", organizationIds: [], reason: "" });
    expect(up).toMatchObject({ rolloutPercent: 50, version: 5, updatedByName: "Richard Mballa" });
    expect(h.calls.at(-1)!.body).toEqual({ stage: "PROGRESSIVE", rollout_percent: 50, organizations: [], reason: "", version: 4 });
    const killed = await h.container.saas.changeFlag(up, { stage: "KILLED", rolloutPercent: "", organizationIds: [], reason: "Erreurs d'affichage sur Linux" });
    expect(killed.stage).toBe("KILLED");
    await expect(h.container.saas.changeFlag(inbox!, { stage: "SELECTED", rolloutPercent: "", organizationIds: ["99999999-9999-4999-8999-999999999999"], reason: "" })).rejects.toMatchObject({ fieldErrors: [{ field: "organizations" }] });
    await expect(setup({ email: "fm@demo.cm" }).container.saas.flags()).rejects.toMatchObject({ status: 403 });
  });
});

describe("billing portal: cancellation (contract)", () => {
  it("cancels with a reason; the server's status is shown afterwards", async () => {
    const h = setup({ email: "ao@demo.cm" });
    const before = h.calls.length;
    await expect(h.container.billing.cancel(ORG, " ", false)).rejects.toMatchObject({ kind: "validation" });
    expect(h.calls.length).toBe(before);
    const s = await h.container.billing.cancel(ORG, "  Fin de nos chantiers  ", true);
    expect(s).toMatchObject({ status: "CANCELLED", cancelledAt: expect.any(String) });
    expect(h.calls.at(-1)).toMatchObject({ method: "POST", path: `/api/v1/organizations/${ORG}/subscription/cancel/`, body: { reason: "Fin de nos chantiers" } });
    expect((await h.container.billing.subscription(ORG))!.status).toBe("CANCELLED");
  });

  it("maps grace and read-only dates from the contract", async () => {
    const world = seed();
    world.orgs[0]!.status = "PAST_DUE";
    const h = setup({ email: "ao@demo.cm", world });
    expect(await h.container.billing.subscription(ORG)).toMatchObject({ status: "PAST_DUE", gracePeriodEndsAt: "2026-12-20T23:59:59Z", readOnlyEndsAt: null, cancelledAt: null });
  });

  it("is refused to members who do not manage billing", async () => {
    const h = setup({ email: "cp@demo.cm" });
    await expect(h.container.billing.cancel(ORG, "Fin de nos chantiers", true)).rejects.toMatchObject({ status: 403 });
  });
});
