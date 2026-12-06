import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PublicRequestForm } from "@/presentation/help/public-request-form";
import { PlatformProvider } from "@/presentation/platform/platform-context";
import { SupportConsole } from "@/presentation/support/console";
import { OrgSupport } from "@/presentation/support/org-support";
import { NewTicketForm, SupportHome, TicketDetail } from "@/presentation/support/support-center";
import { renderInWorkspace, renderUI, setup } from "../harness";

const STAFF: Record<string, [string, string]> = {
  "sup@demo.cm": ["u-sup", "support_agent"],
  "kb@demo.cm": ["u-kb", "content_moderator"],
  "fm@demo.cm": ["u-fm", "finance_manager"],
};

function renderConsole(segments: string[], email = "sup@demo.cm") {
  const h = setup({ email, pathname: "/super-admin/support" });
  const [id, role] = STAFF[email]!;
  renderUI(
    <PlatformProvider userId={id} name="Staff" email={email} platformRole={role}>
      <SupportConsole segments={segments} />
    </PlatformProvider>,
  );
  return h;
}

describe("public request form", () => {
  it("validates, ignores nothing visible, and shows the reference", async () => {
    const h = setup();
    renderUI(<PublicRequestForm kinds={["CONTACT", "SALES", "DEMO"]} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: "Demande de démonstration" }));
    await user.click(screen.getByRole("button", { name: "Demander une démonstration" }));
    await waitFor(() => expect(screen.getByLabelText(/Nom complet/)).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByLabelText(/^Entreprise/)).toHaveAttribute("aria-invalid", "true");
    expect(h.calls).toHaveLength(0);
    await user.type(screen.getByLabelText(/Nom complet/), "Awa Ndiaye");
    await user.type(screen.getByLabelText(/Adresse e-mail/), "awa@example.cm");
    await user.type(screen.getByLabelText(/^Entreprise/), "Bâtir SA");
    await user.type(screen.getByLabelText(/Ce que vous souhaitez voir/), "Le suivi de chantier.");
    await user.click(screen.getByLabelText(/J'accepte/));
    await user.click(screen.getByRole("button", { name: "Demander une démonstration" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/référence CEP-SUP-2026-\d{6}/);
    expect(h.calls.at(-1)?.body).toMatchObject({ kind: "DEMO", company: "Bâtir SA", consent: true });
  });
});

describe("customer support center", () => {
  it("lists the caller's requests with their visibility", async () => {
    setup({ email: "cp@demo.cm" });
    renderUI(<SupportHome />);
    const table = await screen.findByRole("table", { name: "Mes demandes" });
    await within(table).findByText("CEP-SUP-2026-000031");
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(within(table).getByRole("row", { name: /000032/ })).toHaveTextContent("Privée");
    expect(screen.getByText(/ne sont visibles par l'administrateur/)).toBeInTheDocument();
  });

  it("a resolved request can be rated and reopened", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderUI(<TicketDetail id="t-3" />);
    const user = userEvent.setup();
    expect(await screen.findByText("Abonnement renouvelé manuellement.")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: /4 — Satisfait/ }));
    await user.click(screen.getByRole("button", { name: "Envoyer mon avis" }));
    expect(await screen.findByText("Merci pour votre avis.")).toBeInTheDocument();
    expect(h.calls.find((c) => c.path === "/api/v1/support/surveys/")?.body).toMatchObject({ ticket: "t-3", rating: 4 });
    await user.type(screen.getByLabelText("Pourquoi rouvrir cette demande ?"), "Le renouvellement a échoué à nouveau.");
    await user.click(screen.getByRole("button", { name: "Rouvrir la demande" }));
    await waitFor(() => expect(h.calls.some((c) => c.path === "/api/v1/support/tickets/t-3/reopen/")).toBe(true));
  });

  it("new request: secrets are refused; consented diagnostics are reviewed and sent", async () => {
    const h = setup({ email: "cp@demo.cm", search: "type=bug&module=M4&from=/fr/workspace/x" });
    renderUI(<NewTicketForm />);
    const user = userEvent.setup();
    expect(await screen.findByRole("heading", { level: 1, name: "Signaler un bogue" })).toBeInTheDocument();
    expect(screen.getByLabelText("Module concerné")).toHaveValue("M4");
    await user.type(screen.getByLabelText(/^Objet/), "Export PDF vide");
    await user.type(screen.getByLabelText(/^Description/), "Mon mot de passe: azerty");
    await user.click(screen.getByRole("button", { name: "Envoyer la demande" }));
    expect(await screen.findByText(/Retirez ce qui ressemble à un mot de passe/)).toBeInTheDocument();
    expect(h.calls.some((c) => c.path === "/api/v1/support/tickets/" && c.method === "POST")).toBe(false);
    await user.clear(screen.getByLabelText(/^Description/));
    await user.type(screen.getByLabelText(/^Description/), "Le PDF ne contient aucune ligne.");
    await user.click(screen.getByLabelText("Je souhaite joindre un diagnostic technique"));
    expect(screen.getByText(/Voici exactement ce qui sera envoyé/)).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /Navigateur/ }));
    await user.click(screen.getByRole("button", { name: "Envoyer la demande" }));
    await waitFor(() => expect(h.router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/account\/support\/tickets\//)));
    const diag = h.calls.find((c) => c.path === "/api/v1/support/diagnostics/")!;
    expect(diag.body.consent).toBe(true);
    expect(diag.body.items).not.toHaveProperty("browser");
    expect(diag.body.items).toHaveProperty("route", "/fr/workspace/x");
    expect(h.calls.find((c) => c.path === "/api/v1/support/tickets/" && c.method === "POST")?.body).toMatchObject({ module: "M4", department: "TECHNICAL", diagnostics: expect.stringMatching(/^dg/) });
  });
});

describe("organization support panel", () => {
  it("shows shared requests only and lets the admin grant support access", async () => {
    const h = setup({ email: "ao@demo.cm" });
    renderInWorkspace(<OrgSupport />, h);
    const user = userEvent.setup();
    const shared = await screen.findByRole("table", { name: "Demandes partagées" });
    await within(shared).findByText("CEP-SUP-2026-000031");
    expect(within(shared).queryByText("Question sur ma fiche de paie")).toBeNull();
    expect(within(shared).queryByText("Problème personnel de connexion")).toBeNull();
    await user.click(await screen.findByRole("button", { name: "Accorder l'accès pour CEP-SUP-2026-000031" }));
    expect(await screen.findByRole("button", { name: "Révoquer l'accès pour CEP-SUP-2026-000031" })).toBeInTheDocument();
  });
});

describe("super admin support console", () => {
  it("agents get 21 sections and a ticket workspace without forbidden customer fields", async () => {
    renderConsole(["tickets", "t-1"]);
    const nav = screen.getByRole("navigation", { name: "Centre de support" });
    expect(within(nav).getAllByRole("link")).toHaveLength(21);
    expect(await screen.findByText("Prioritaire")).toBeInTheDocument();
    expect(screen.queryByText(/pbkdf2/)).toBeNull();
    expect(await screen.findByText("Reproduit sur la version 1.4.2.")).toBeInTheDocument();
    expect(screen.getByText("Jamais visibles par le client.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ajouter la note" })).toBeInTheDocument();
  });

  it("metrics the API cannot compute are shown as not available", async () => {
    renderConsole([]);
    expect(await screen.findByText("Demandes ouvertes")).toBeInTheDocument();
    renderConsole(["analytics"]);
    expect((await screen.findAllByText("Non disponible")).length).toBeGreaterThanOrEqual(2);
  });

  it("knowledge-base editors see five sections, no metrics and cannot act on tickets", async () => {
    const h = renderConsole([], "kb@demo.cm");
    const nav = screen.getByRole("navigation", { name: "Centre de support" });
    expect(within(nav).getAllByRole("link").map((l) => l.textContent)).toEqual(["Vue d'ensemble", "Base de connaissances", "Réponses types", "Bogues signalés", "Demandes de fonctionnalités"]);
    expect(screen.getByText(/les demandes des clients sont traitées par les agents/)).toBeInTheDocument();
    expect(h.calls.some((c) => c.path.includes("analytics"))).toBe(false);
  });

  it("other platform roles and unknown sections are refused", () => {
    renderConsole([], "fm@demo.cm");
    expect(screen.queryByRole("navigation", { name: "Centre de support" })).toBeNull();
    renderConsole(["nope"]);
    expect(screen.queryAllByRole("navigation", { name: "Centre de support" })).toHaveLength(0);
  });
});
