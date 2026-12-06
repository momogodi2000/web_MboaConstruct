import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DefectPortal } from "@/presentation/portal/defects";
import { SupplierPortal } from "@/presentation/portal/supplier-portal";
import { renderInWorkspace, setup } from "../harness";

describe("supplier portal", () => {
  it("edits contact details, adds a catalogue item and answers an open request", async () => {
    const h = setup({ email: "fou@demo.cm" });
    renderInWorkspace(<SupplierPortal />, h);
    const user = userEvent.setup();
    expect(await screen.findByText("Kamga Matériaux SARL")).toBeInTheDocument();
    expect(screen.queryByLabelText("Note moyenne")).toBeNull();
    const phone = screen.getByLabelText("Téléphone");
    await user.clear(phone);
    await user.type(phone, "+237 677 11 22 33");
    await user.click(screen.getByRole("button", { name: "Enregistrer ma fiche" }));
    expect(await screen.findByText("Votre fiche est enregistrée.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Nouvel article" }));
    const form = screen.getByRole("form", { name: "Nouvel article" });
    await user.type(within(form).getByLabelText(/^Désignation/), "Gravier 5/15");
    await user.type(within(form).getByLabelText(/^Unité/), "tonne");
    await user.type(within(form).getByLabelText(/^Prix unitaire/), "0");
    await user.click(within(form).getByRole("button", { name: "Ajouter l'article" }));
    expect(await within(form).findByText("Montant invalide : supérieur à 0, 2 décimales au plus.")).toBeInTheDocument();
    await user.clear(within(form).getByLabelText(/^Prix unitaire/));
    await user.type(within(form).getByLabelText(/^Prix unitaire/), "18500");
    await user.click(within(form).getByRole("button", { name: "Ajouter l'article" }));
    expect(await screen.findByText("« Gravier 5/15 » est enregistré.")).toBeInTheDocument();
    expect(await screen.findByRole("row", { name: /Gravier 5\/15/ })).toHaveTextContent("tonne");

    const requests = await screen.findByRole("table", { name: "Demandes de prix reçues" });
    expect(within(requests).queryByRole("button", { name: "Répondre à DDP-2026-011" })).toBeNull();
    await user.click(within(requests).getByRole("button", { name: "Répondre à DDP-2026-018" }));
    const quote = screen.getByRole("form", { name: "Offre pour DDP-2026-018" });
    await user.type(within(quote).getByLabelText(/^Montant total/), "3120000");
    await user.type(within(quote).getByLabelText(/^Conditions de paiement/), "30 jours");
    await user.type(within(quote).getByLabelText(/^Précisions/), "Livraison sur chantier incluse");
    await user.click(within(quote).getByRole("button", { name: "Envoyer l'offre" }));
    expect(await screen.findByText("Votre offre pour DDP-2026-018 est envoyée.")).toBeInTheDocument();
  });
});

describe("defect portal", () => {
  it("lets the client report a defect on works under warranty", async () => {
    const h = setup({ email: "cli@demo.cm" });
    renderInWorkspace(<DefectPortal />, h);
    const user = userEvent.setup();
    const works = await screen.findByRole("table", { name: "Ouvrages réceptionnés" });
    expect(within(works).getByRole("row", { name: /Pont de la Dibamba/ })).toHaveTextContent("Garantie échue");
    const form = screen.getByRole("form", { name: "Signaler un désordre" });
    expect(within(form).getByLabelText("Projet")).toHaveTextContent("Immeuble R+4 Bonapriso");
    expect(within(form).getByLabelText("Projet")).not.toHaveTextContent("Pont de la Dibamba");
    await user.click(within(form).getByRole("button", { name: "Envoyer le signalement" }));
    expect(await within(form).findByText("Indiquez le désordre (5 caractères au moins).")).toBeInTheDocument();
    await user.type(within(form).getByLabelText(/^Désordre/), "Fissure en façade");
    await user.type(within(form).getByLabelText(/^Emplacement/), "Façade est, 3e étage");
    await user.type(within(form).getByLabelText(/^Description/), "Fissure verticale de 1 m sous la fenêtre");
    await user.click(within(form).getByRole("button", { name: "Envoyer le signalement" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/Signalement RES-2026-\d+ envoyé\./);
    expect(await screen.findByRole("row", { name: /Fissure en façade/ })).toHaveTextContent("Signalée");
  });

  it("lets the contractor acknowledge a defect; a late first answer is flagged", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderInWorkspace(<DefectPortal />, h);
    const user = userEvent.setup();
    const row = await screen.findByRole("row", { name: /Infiltration en toiture-terrasse/ });
    expect(row).toHaveTextContent("Réponse en retard");
    await user.click(within(row).getByRole("button", { name: "Prendre en compte : RES-2026-004" }));
    expect(await screen.findByRole("status")).toHaveTextContent("RES-2026-004 : Prise en compte.");
  });
});
