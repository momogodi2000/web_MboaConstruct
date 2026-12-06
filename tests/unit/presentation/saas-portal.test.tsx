import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AdminBilling } from "@/presentation/admin/billing";
import { PlatformCrm, PlatformFlags, PlatformMetrics } from "@/presentation/platform/saas";
import { PlatformProvider } from "@/presentation/platform/platform-context";
import { RoleDashboard } from "@/presentation/workspace/dashboard";
import { OpenInDesktop } from "@/presentation/workspace/open-in-desktop";
import { seed } from "../../e2e/mock-api/world.ts";
import { Providers, renderInWorkspace, setup } from "../harness";

const ORG = "11111111-1111-4111-8111-111111111111";
const PROJECT = "aaaaaaaa-0000-4000-8000-000000000001";

function renderPlatform(ui: React.ReactElement, email: string, role: string) {
  return render(
    <Providers>
      <PlatformProvider userId="u" name="Staff" email={email} platformRole={role}>
        {ui}
      </PlatformProvider>
    </Providers>,
  );
}

describe("Super Admin SaaS screens", () => {
  it("CRM: consent is visible per prospect; a prospect is created and moved", async () => {
    setup({ email: "sales@demo.cm" });
    renderPlatform(<PlatformCrm />, "sales@demo.cm", "sales");
    const user = userEvent.setup();
    const table = await screen.findByRole("table", { name: "Prospects" });
    expect(within(table).getByRole("row", { name: /Groupe Ndjock BTP/ })).toHaveTextContent("Consentement enregistré");
    expect(within(table).getByRole("row", { name: /Dakar Bâtiment SA/ })).toHaveTextContent("Pas de marketing");
    const form = screen.getByRole("form", { name: "Nouveau prospect" });
    expect(within(form).getByRole("checkbox", { name: /communications marketing/ })).not.toBeChecked();
    await user.click(within(form).getByRole("button", { name: "Enregistrer le prospect" }));
    expect(await within(form).findByText("Indiquez l'organisation.")).toBeInTheDocument();
    await user.type(within(form).getByLabelText(/^Organisation/), "Lomé Construction");
    await user.type(within(form).getByLabelText(/^Contact/), "Kossi Amegah");
    await user.type(within(form).getByLabelText(/^E-mail/), "k.amegah@lomecons.tg");
    await user.clear(within(form).getByLabelText(/^Pays/));
    await user.type(within(form).getByLabelText(/^Pays/), "TG");
    await user.type(within(form).getByLabelText(/^Origine/), "Recommandation");
    await user.click(within(form).getByRole("button", { name: "Enregistrer le prospect" }));
    expect(await screen.findByText("Prospect « Lomé Construction » enregistré.")).toBeInTheDocument();
    const row = await screen.findByRole("row", { name: /Lomé Construction/ });
    await user.click(within(row).getByRole("button", { name: "Contacté : Lomé Construction" }));
    expect(await screen.findByText("Lomé Construction : Contacté.")).toBeInTheDocument();
  });

  it("metrics: the server's figures per period", async () => {
    setup({ email: "fm@demo.cm" });
    renderPlatform(<PlatformMetrics />, "fm@demo.cm", "finance_manager");
    expect(await screen.findByRole("table", { name: "Par offre" })).toHaveTextContent("Professionnel");
    expect(screen.getByText("Revenu annuel récurrent")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Par pays" })).toHaveTextContent("Sénégal");
    expect(screen.getByText("2.4 %")).toBeInTheDocument();
  });

  it("flags: the kill switch asks for a reason, then withdraws the feature", async () => {
    setup({ email: "rm@demo.cm" });
    renderPlatform(<PlatformFlags />, "rm@demo.cm", "release_manager");
    const user = userEvent.setup();
    const row = await screen.findByRole("row", { name: /bim-viewer-v2/ });
    expect(row).toHaveTextContent("25 % des organisations");
    await user.click(within(row).getByRole("button", { name: "Modifier bim-viewer-v2" }));
    const dialog = await screen.findByRole("dialog");
    await user.selectOptions(within(dialog).getByLabelText(/^Étape/), "KILLED");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    expect(await within(dialog).findByText("Indiquez le motif (10 caractères au moins).")).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/^Motif/), "Erreurs d'affichage sur Linux");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("bim-viewer-v2 : Coupe-circuit.")).toBeInTheDocument();
  });
});

describe("billing portal", () => {
  it("shows a failed payment and preselects the current plan to pay it again", async () => {
    const world = seed();
    world.orgs[0]!.status = "PAST_DUE";
    const h = setup({ email: "ao@demo.cm", world });
    renderInWorkspace(<AdminBilling />, h);
    const user = userEvent.setup();
    const alert = (await screen.findByText(/Le dernier paiement a échoué/)).closest(".ce-alert") as HTMLElement;
    expect(alert).toHaveAttribute("role", "alert");
    await user.click(within(alert).getByRole("button", { name: "Régler maintenant" }));
    expect(screen.getByLabelText(/^Nouvelle offre/)).toHaveValue("PLAN_PROFESSIONNEL");
  });

  it("cancels with a reason and an explicit confirmation", async () => {
    const h = setup({ email: "ao@demo.cm" });
    renderInWorkspace(<AdminBilling />, h);
    const user = userEvent.setup();
    const form = await screen.findByRole("form", { name: "Résilier l'abonnement" });
    await user.click(within(form).getByRole("button", { name: "Résilier l'abonnement" }));
    expect(await within(form).findByText("Indiquez le motif (5 caractères au moins).")).toBeInTheDocument();
    expect(within(form).getByText("Cochez la case pour confirmer.")).toBeInTheDocument();
    await user.type(within(form).getByLabelText(/^Motif de la résiliation/), "Fin de nos chantiers");
    await user.click(within(form).getByRole("checkbox"));
    await user.click(within(form).getByRole("button", { name: "Résilier l'abonnement" }));
    expect(await screen.findByText(/Résiliation enregistrée/)).toBeInTheDocument();
    expect(await screen.findByText(/Abonnement résilié/)).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Résilier l'abonnement" })).toBeNull();
  });
});

describe("role dashboard and desktop link", () => {
  it("gives the client its own shortcuts", async () => {
    const h = setup({ email: "cli@demo.cm" });
    renderInWorkspace(<RoleDashboard />, h);
    const nav = screen.getByRole("navigation", { name: "Raccourcis" });
    expect(within(nav).getByRole("link", { name: "Réception et garantie" })).toHaveAttribute("href", `/workspace/${ORG}/portal/defects`);
    expect(within(nav).queryByRole("link", { name: "Boîte de validation" })).toBeNull();
  });

  it("builds the desktop link from identifiers only, and hides it without a scheme", () => {
    const { rerender } = render(
      <Providers>
        <OpenInDesktop scheme="constructease" target={{ kind: "project", projectId: PROJECT, organizationId: ORG }} />
      </Providers>,
    );
    expect(screen.getByRole("link", { name: "Ouvrir dans l'application de bureau" })).toHaveAttribute("href", `constructease://open?organization=${ORG}&project=${PROJECT}`);
    rerender(
      <Providers>
        <OpenInDesktop scheme="javascript" target={{ kind: "project", projectId: PROJECT, organizationId: ORG }} />
      </Providers>,
    );
    expect(screen.queryByRole("link")).toBeNull();
  });
});
