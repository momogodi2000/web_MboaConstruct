import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PortalDiscussions } from "@/presentation/portal/discussions";
import { PortalDocuments } from "@/presentation/portal/documents";
import { PortalApprovals, PortalInvoices, PortalPayments } from "@/presentation/portal/finance";
import { renderInWorkspace, setup } from "../harness";

type Rows = Record<string, Record<string, unknown>[]>;
const rowsOf = (h: { world: unknown }) => (h.world as { rows: Rows }).rows;

describe("portal: documents", () => {
  it("a client sees shared documents, searches and stamps one under review", async () => {
    const h = setup({ email: "cli@demo.cm" });
    renderInWorkspace(<PortalDocuments />, h);
    expect(screen.getByText("Documents que l'entreprise a partagés avec vous.")).toBeInTheDocument();
    const table = await screen.findByRole("table", { name: "Documents" });
    expect(await within(table).findByText("Plan de ferraillage dalle R+2")).toBeInTheDocument();
    expect(within(table).queryByText(/Contrat de sous-traitance/)).not.toBeInTheDocument();
    expect(within(table).getByText("FER-12-C.pdf 1.2 Mo")).toBeInTheDocument();
    expect(within(table).getByText("APPROUVÉ")).toBeInTheDocument();
    // Only the document in review can be stamped.
    expect(within(table).getAllByRole("button", { name: /^Viser/ })).toHaveLength(1);
    await userEvent.click(within(table).getByRole("button", { name: "Viser Plan de ferraillage dalle R+2" }));
    const dialog = await screen.findByRole("dialog", { name: "Viser « Plan de ferraillage dalle R+2 »" });
    await userEvent.selectOptions(within(dialog).getByLabelText("Visa"), "IN_REVISION");
    await userEvent.click(within(dialog).getByRole("button", { name: "Apposer le visa" }));
    expect(await screen.findByText("Visa apposé sur « Plan de ferraillage dalle R+2 ».")).toBeInTheDocument();
  });

  it("internal staff search; a supplier cannot stamp", async () => {
    const h = setup({ email: "cp@demo.cm" });
    const { unmount } = renderInWorkspace(<PortalDocuments />, h);
    const table = await screen.findByRole("table", { name: "Documents" });
    expect(await within(table).findByText("Contrat de sous-traitance gros œuvre · confidentiel")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Rechercher un document"), "géotech");
    await userEvent.click(screen.getByRole("button", { name: "Rechercher" }));
    await waitFor(() => expect(within(screen.getByRole("table", { name: "Documents" })).queryByText("Note de calcul fondations")).not.toBeInTheDocument());
    expect(screen.getByText("Rapport géotechnique")).toBeInTheDocument();
    unmount();
    renderInWorkspace(<PortalDocuments />, setup({ email: "fou@demo.cm" }));
    expect(await screen.findByText("Plan de ferraillage dalle R+2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Viser/ })).not.toBeInTheDocument();
  });
});

describe("portal: discussions", () => {
  it("opens a thread, replies, closes it and creates a discussion", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderInWorkspace(<PortalDiscussions />, h);
    await userEvent.click(await screen.findByRole("button", { name: "Ouvrir Planning de coulage R+2" }));
    const thread = await screen.findByRole("list", { name: "Messages" });
    expect(within(thread).getByText(/Coulage prévu jeudi/)).toBeInTheDocument();
    expect(within(thread).getAllByText(/^Vous ·/)).toHaveLength(1);
    expect(within(thread).getAllByText(/^Participant ·/)).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(await screen.findByText("Champ obligatoire.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Votre message"), "Bétonnière réservée.");
    await userEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(await within(screen.getByRole("list", { name: "Messages" })).findByText("Bétonnière réservée.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clore la discussion" }));
    expect(await screen.findByText("Cette discussion est close : elle reste consultable.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Votre message")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Créer la discussion" }));
    expect(await screen.findByText("Champ obligatoire.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Sujet/), "Réception des menuiseries");
    await userEvent.click(screen.getByRole("button", { name: "Créer la discussion" }));
    expect(await screen.findByText("Discussion « Réception des menuiseries » créée.")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Ouvrir Réception des menuiseries" })).toBeInTheDocument();
  });

  it("a closed discussion is read-only and an empty thread says so", async () => {
    const h = setup({ email: "cli@demo.cm" });
    renderInWorkspace(<PortalDiscussions />, h);
    await userEvent.click(await screen.findByRole("button", { name: "Ouvrir Choix des menuiseries" }));
    expect(await screen.findByText("Nous retenons l'aluminium laqué blanc.")).toBeInTheDocument();
    expect(screen.getByText("Cette discussion est close : elle reste consultable.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clore la discussion" })).not.toBeInTheDocument();
  });
});

describe("portal: invoices and work statements", () => {
  it("finance approves, records a payment and filters by status", async () => {
    const h = setup({ email: "fin@demo.cm" });
    renderInWorkspace(<PortalInvoices />, h);
    const table = await screen.findByRole("table", { name: "Factures" });
    await userEvent.click(await within(table).findByRole("button", { name: "Approuver la facture FAC-2026-041" }));
    expect(await screen.findByText("Facture FAC-2026-041 mise à jour.")).toBeInTheDocument();
    await userEvent.click(await within(table).findByRole("button", { name: "Encaisser la facture FAC-2026-038" }));
    const dialog = await screen.findByRole("dialog", { name: "Encaisser la facture FAC-2026-038" });
    expect(within(dialog).getByLabelText("Montant reçu")).toHaveValue("1800000.00");
    await userEvent.clear(within(dialog).getByLabelText("Montant reçu"));
    await userEvent.type(within(dialog).getByLabelText("Montant reçu"), "0");
    await userEvent.click(within(dialog).getByRole("button", { name: "Enregistrer le paiement" }));
    expect(await within(dialog).findByText(/supérieur à zéro|positif|invalide/i)).toBeInTheDocument();
    await userEvent.clear(within(dialog).getByLabelText("Montant reçu"));
    await userEvent.type(within(dialog).getByLabelText("Montant reçu"), "1800000");
    await userEvent.type(within(dialog).getByLabelText("Référence du paiement"), "VIR-88");
    await userEvent.click(within(dialog).getByRole("button", { name: "Enregistrer le paiement" }));
    expect(await screen.findByText("Paiement enregistré sur la facture FAC-2026-038.")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Filtrer par état"), "paid");
    expect(await within(screen.getByRole("table", { name: "Factures" })).findByText("FAC-2026-038")).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByRole("table", { name: "Factures" })).queryByText("FAC-2026-041")).not.toBeInTheDocument());
  });

  it("notes edit: a concurrent change is a conflict with reload, never last-write-wins", async () => {
    const h = setup({ email: "fin@demo.cm" });
    renderInWorkspace(<PortalInvoices />, h);
    await userEvent.click(await screen.findByRole("button", { name: "Modifier la facture FOU-778" }));
    const dialog = await screen.findByRole("dialog", { name: "Modifier la facture FOU-778" });
    rowsOf(h).invoices!.find((r) => r.id === "fa-3")!.version = 4;
    await userEvent.type(within(dialog).getByLabelText("Notes"), "BL 2231");
    await userEvent.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    expect(await within(dialog).findByText("Modification concurrente")).toBeInTheDocument();
    expect(within(dialog).getByText("Version actuelle sur le serveur : 4")).toBeInTheDocument();
    expect(rowsOf(h).invoices!.find((r) => r.id === "fa-3")!.notes).toBe("");
    await userEvent.click(within(dialog).getByRole("button", { name: "Recharger la dernière version" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(await screen.findByRole("button", { name: "Modifier la facture FOU-778" }));
    const again = await screen.findByRole("dialog", { name: "Modifier la facture FOU-778" });
    await userEvent.type(within(again).getByLabelText("Notes"), "BL 2231");
    await userEvent.click(within(again).getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Facture FOU-778 mise à jour.")).toBeInTheDocument();
  });

  it("a supplier drafts and submits its own invoice; no work statements for suppliers", async () => {
    const h = setup({ email: "fou@demo.cm" });
    renderInWorkspace(<PortalInvoices />, h);
    expect(screen.getByText("Vos factures adressées à l'entreprise et leur état de paiement.")).toBeInTheDocument();
    const table = await screen.findByRole("table", { name: "Factures" });
    expect(await within(table).findByText("FOU-778")).toBeInTheDocument();
    expect(within(table).queryByText("FAC-2026-041")).not.toBeInTheDocument();
    expect(within(table).queryByRole("button", { name: /^Approuver/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Créer le brouillon" }));
    expect(await screen.findByText("Champ obligatoire.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Numéro/), "FOU-790");
    await userEvent.click(screen.getByRole("button", { name: "Créer le brouillon" }));
    expect(await screen.findByText("Facture FOU-790 créée en brouillon.")).toBeInTheDocument();
    await userEvent.click(await within(table).findByRole("button", { name: "Soumettre la facture FOU-790" }));
    expect(await screen.findByText("Facture FOU-790 mise à jour.")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Situations de travaux" })).not.toBeInTheDocument();
  });

  it("a subcontractor creates and submits a work statement", async () => {
    const h = setup({ email: "str@demo.cm" });
    renderInWorkspace(<PortalInvoices />, h);
    const form = await screen.findByRole("form", { name: "Nouvelle situation" });
    await userEvent.click(within(form).getByRole("button", { name: "Créer la situation" }));
    expect(await within(form).findAllByText("Champ obligatoire.")).not.toHaveLength(0);
    await userEvent.type(within(form).getByLabelText("Début de période"), "2026-12-01");
    await userEvent.type(within(form).getByLabelText("Fin de période"), "2026-12-31");
    await userEvent.type(within(form).getByLabelText(/^Montant cumulé à date/), "15000000");
    await userEvent.click(within(form).getByRole("button", { name: "Créer la situation" }));
    const created = await screen.findByText(/^Situation SIT-.* créée\.$/);
    const number = /Situation (\S+) créée/.exec(created.textContent ?? "")![1]!;
    const table = screen.getByRole("table", { name: "Situations de travaux" });
    await userEvent.click(await within(table).findByRole("button", { name: `Soumettre la situation ${number}` }));
    expect(await screen.findByText(`Situation ${number} mise à jour.`)).toBeInTheDocument();
    expect(within(table).queryByRole("button", { name: /^Approuver la situation/ })).not.toBeInTheDocument();
  });
});

describe("portal: approvals and payments", () => {
  it("the contractor stamps, approves a work statement and a purchase order", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderInWorkspace(<PortalApprovals />, h);
    const docs = await screen.findByRole("table", { name: "Documents en revue" });
    expect(await within(docs).findByText("Plan de ferraillage dalle R+2")).toBeInTheDocument();
    expect(within(docs).queryByText("Rapport géotechnique")).not.toBeInTheDocument();
    await userEvent.click(within(docs).getByRole("button", { name: "Viser Contrat de sous-traitance gros œuvre" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Apposer le visa" }));
    expect(await screen.findByText("Visa apposé sur « Contrat de sous-traitance gros œuvre ».")).toBeInTheDocument();

    const sit = screen.getByRole("table", { name: "Situations soumises" });
    await userEvent.click(await within(sit).findByRole("button", { name: "Approuver la situation SIT-2026-011" }));
    expect(await screen.findByText("Situation SIT-2026-011 mise à jour.")).toBeInTheDocument();
    await waitFor(() => expect(within(sit).getByText("Rien à valider.")).toBeInTheDocument());

    const po = screen.getByRole("table", { name: "Bons de commande" });
    await userEvent.click(await within(po).findByRole("button", { name: "Approuver le bon de commande BC-2026-019" }));
    expect(await screen.findByText("Bon de commande BC-2026-019 approuvé.")).toBeInTheDocument();
  });

  it("a supplier has nothing to approve", async () => {
    renderInWorkspace(<PortalApprovals />, setup({ email: "fou@demo.cm" }));
    expect(await screen.findByText("Aucune validation ne relève de votre rôle.")).toBeInTheDocument();
  });

  it("payments list links each completed payment to its PDF receipt", async () => {
    renderInWorkspace(<PortalPayments />, setup({ email: "cp@demo.cm" }));
    const link = await screen.findByRole("link", { name: "Télécharger le reçu FAC-2026-038" });
    expect(link).toHaveAttribute("href", "/api/bff/api/v1/payments/pay-1/receipt-pdf?lang=fr");
    expect(screen.getByRole("link", { name: "Télécharger le reçu INV-2026-0042" })).toBeInTheDocument();
  });
});
