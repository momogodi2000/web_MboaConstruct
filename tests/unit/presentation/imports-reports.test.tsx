import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ImportCenter } from "@/presentation/work/imports";
import { ReportCenter } from "@/presentation/work/reports";
import { WorkspaceSupport } from "@/presentation/work/support";
import { ORG_SAWA, renderInWorkspace, setup } from "../harness";

const file = (text: string, name = "taches.csv") => new File([text], name, { type: "text/csv" });

describe("import center", () => {
  it("previews a CSV, warns about formulas and missing columns, then validates and imports", async () => {
    const h = setup({ email: "cp@demo.cm" });
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() });
    renderInWorkspace(<ImportCenter />, h);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Nouvel import" });
    await user.click(screen.getByRole("button", { name: "Télécharger le modèle CSV" }));
    expect(URL.createObjectURL).toHaveBeenCalled();
    await user.upload(screen.getByLabelText("Fichier"), file("Nom;Remarque\nCoffrage;=1+1\n"));
    expect(await screen.findByText("Colonnes obligatoires absentes : Début, Fin.")).toBeInTheDocument();
    expect(screen.getByText(/1 cellule ressemble à une formule \(ligne 2, colonne 2\)/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Envoyer pour validation" })).toBeDisabled();
    await user.upload(screen.getByLabelText("Fichier"), file("Nom;Début;Fin\nCoffrage;2026-01-05;2026-01-09\n;2026-01-10;2026-01-12\n"));
    expect(await screen.findByRole("table", { name: "Aperçu des 2 premières lignes" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Envoyer pour validation" }));
    expect(await screen.findByRole("heading", { name: "Import « taches.csv »" })).toBeInTheDocument();
    expect(await screen.findByText("Validé", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Lignes en erreur (1)" })).toHaveTextContent("Valeur obligatoire manquante : Nom.");
    await user.click(screen.getByRole("button", { name: "Importer uniquement la ligne valide" }));
    // The job card and the refreshed history both say so.
    expect((await screen.findAllByText("Terminé", {}, { timeout: 5000 })).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Nouvel import" }));
    expect(await screen.findByRole("row", { name: /taches\.csv/ })).toHaveTextContent("1 valides sur 2, 1 importées");
  });

  it("refuses a wrong format or an oversized file before sending", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderInWorkspace(<ImportCenter />, h);
    const user = userEvent.setup({ applyAccept: false });
    await screen.findByLabelText("Fichier");
    await user.upload(screen.getByLabelText("Fichier"), file("x", "taches.ods"));
    expect(await screen.findByText("Format non pris en charge. Formats acceptés : csv, xlsx.")).toBeInTheDocument();
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "gros.xlsx");
    await user.upload(screen.getByLabelText("Fichier"), big);
    expect(await screen.findByText("Fichier trop volumineux (5 Mo au maximum).")).toBeInTheDocument();
    expect(h.calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });
});

describe("report center", () => {
  it("prepares an export, follows it and downloads it", async () => {
    const h = setup({ email: "cp@demo.cm" });
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() });
    renderInWorkspace(<ReportCenter />, h);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText("Données"), "project_invoices");
    await user.selectOptions(screen.getByLabelText("Format"), "pdf");
    await user.click(screen.getByRole("button", { name: "Préparer l'export" }));
    const list = await screen.findByRole("list", { name: "Exports de cette session" });
    const ready = await within(list).findByRole("button", { name: "Télécharger Factures" }, { timeout: 8000 });
    expect(list).toHaveTextContent("PDF");
    await user.click(ready);
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
    expect(h.calls.some((c) => c.path.endsWith("/download/"))).toBe(true);
  });

  it("lists this organization's schedules and creates one", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderInWorkspace(<ReportCenter />, h);
    const table = await screen.findByRole("table", { name: "Rapports programmés" });
    await within(table).findByText("Rapport mensuel de direction");
    expect(table).not.toHaveTextContent("Weekly Wouri digest");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Programmer" }));
    expect(await screen.findByText("Indiquez un nom (200 caractères au maximum).")).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Nom/), "Hebdo chantier");
    await user.type(screen.getByLabelText(/^Destinataires/), "a@btpsawa.cm; b@btpsawa.cm");
    await user.click(screen.getByRole("button", { name: "Programmer" }));
    expect(await screen.findByRole("status")).toHaveTextContent("« Hebdo chantier » est programmé.");
    expect(h.calls.find((c) => c.method === "POST")?.body).toMatchObject({ recipient_emails: ["a@btpsawa.cm", "b@btpsawa.cm"] });
    await user.click(await within(table).findByRole("button", { name: "Mettre en pause Hebdo chantier" }));
    await waitFor(() => expect(within(table).getByRole("row", { name: /Hebdo chantier/ })).toHaveTextContent("En pause"));
    await user.click(within(table).getByRole("button", { name: "Supprimer Hebdo chantier" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Supprimer" }));
    expect(await screen.findByRole("status")).toHaveTextContent("« Hebdo chantier » a été supprimé.");
  });

  it("a role without export rights sees why", async () => {
    const h = setup({ email: "doc@demo.cm" });
    renderInWorkspace(<ReportCenter />, h);
    expect(screen.getByText("Votre rôle ou votre formule ne permet pas d'exporter des données.")).toBeInTheDocument();
  });
});

describe("workspace support", () => {
  it("lists the user's requests for this organization with links that carry it", async () => {
    const h = setup({ email: "cp@demo.cm", pathname: `/workspace/${ORG_SAWA}/support` });
    renderInWorkspace(<WorkspaceSupport />, h);
    await screen.findByRole("table", { name: "Mes demandes pour cette organisation" });
    expect(screen.getByRole("link", { name: "Nouvelle demande" })).toHaveAttribute("href", "/account/support/new");
    expect(h.calls.find((c) => c.path === "/api/v1/support/tickets/")?.search).toContain(`organization=${ORG_SAWA}`);
  });
});
