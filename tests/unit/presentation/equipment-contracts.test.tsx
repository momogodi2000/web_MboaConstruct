import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ContractRegister } from "@/presentation/operations/contracts";
import { EquipmentRegister } from "@/presentation/operations/equipment";
import { renderInWorkspace, setup } from "../harness";

describe("equipment register", () => {
  it("is read-only on the web and shows utilisation, fuel and work orders", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderInWorkspace(<EquipmentRegister />, h);
    expect(screen.getByText(/se saisissent dans l'application de bureau/)).toBeInTheDocument();
    const table = await screen.findByRole("table", { name: "Registre du matériel" });
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(within(table).getByRole("row", { name: /Grue mobile/ })).toHaveTextContent("Loué");
    expect(screen.queryByRole("button", { name: /Ajouter|Affecter|Enregistrer/ })).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Voir le détail de Pelle hydraulique CAT 320" }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("54 jours affectés sur les 90 derniers jours (60 %).")).toBeInTheDocument();
    expect(await within(dialog).findByRole("table", { name: "Pleins de carburant" })).toHaveTextContent("120.50");
    expect(within(dialog).getByText(/Total : 218.50 L/)).toBeInTheDocument();
    expect(await within(dialog).findByRole("table", { name: "Ordres de travail de maintenance" })).toHaveTextContent("Vidange 500 h");
  });
});

describe("contract register", () => {
  it("moves a contract along the transitions the server offers", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderInWorkspace(<ContractRegister />, h);
    const user = userEvent.setup();
    await screen.findByRole("table", { name: "Contrats de l'organisation" });
    await user.click(screen.getByRole("button", { name: "Ouvrir le contrat CT-2026-011" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("button", { name: /Clos/ })).toBeNull();
    await user.type(within(dialog).getByLabelText("Note (facultative)"), "Offre finale reçue");
    await user.click(within(dialog).getByRole("button", { name: "Passer à « En attente d'approbation »" }));
    expect(await within(dialog).findByRole("status")).toHaveTextContent("Le contrat est passé à l'état « En attente d'approbation ».");
    expect(h.calls.find((x) => x.method === "POST")!.body).toMatchObject({ to: "PENDING_APPROVAL", note: "Offre finale reçue", version: 1 });
  });

  it("records a claim decision as a person's, with a reason", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderInWorkspace(<ContractRegister />, h);
    const user = userEvent.setup();
    await screen.findByRole("table", { name: "Contrats de l'organisation" });
    await user.click(screen.getByRole("button", { name: "Ouvrir le contrat CT-2026-004" }));
    const dialog = await screen.findByRole("dialog");
    const claims = await within(dialog).findByRole("table", { name: "Réclamations du contrat CT-2026-004" });
    expect(within(claims).queryByRole("button", { name: "Statuer sur RCL-2026-003" })).toBeNull();
    await user.click(within(claims).getByRole("button", { name: "Statuer sur RCL-2026-002" }));
    const form = within(dialog).getByRole("region", { name: "Décision sur la réclamation RCL-2026-002" });
    expect(within(form).getByText(/le logiciel ne calcule aucun droit/)).toBeInTheDocument();
    await user.click(within(form).getByRole("button", { name: "Enregistrer la décision" }));
    expect(await within(form).findByText("Indiquez le motif de la décision (10 caractères au moins).")).toBeInTheDocument();
    await user.selectOptions(within(form).getByLabelText("Décision"), "REJECTED");
    await user.type(within(form).getByLabelText(/^Motif/), "Pluviométrie dans les normes saisonnières");
    await user.click(within(form).getByRole("button", { name: "Enregistrer la décision" }));
    expect(await within(dialog).findByRole("status")).toHaveTextContent("Réclamation RCL-2026-002 rejetée.");
    expect(await within(dialog).findByRole("row", { name: /RCL-2026-002/ })).toHaveTextContent("Rejetée");
    const late = within(dialog).getByRole("table", { name: "Obligations du contrat CT-2026-004" });
    expect(within(late).getByRole("row", { name: /garantie de bonne exécution/ })).toHaveTextContent("En retard");
  });
});
