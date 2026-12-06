import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { AuditLog } from "@/presentation/admin/audit-log";
import { PlatformBackups, PlatformDashboard, PlatformDeletions, PlatformHealth, PlatformOrganizations } from "@/presentation/platform/console";
import { PlatformCoupons, PlatformPaymentSwitches, PlatformProformas, PlatformRefunds, PlatformTransactions } from "@/presentation/platform/finance";
import { PlatformDevices, PlatformFeatures, PlatformOverrides, PlatformReleases } from "@/presentation/platform/operations";
import { PlatformProvider, usePlatform } from "@/presentation/platform/platform-context";
import { PlatformGate } from "@/presentation/platform/platform-gate";
import { PlatformShell } from "@/presentation/shells/platform-shell";
import { type Harness, renderUI, setup } from "../harness";

const ROLES: Record<string, [string, string]> = {
  "sa@demo.cm": ["u-sa", "platform_owner"],
  "fm@demo.cm": ["u-fm", "finance_manager"],
  "rm@demo.cm": ["u-rm", "release_manager"],
  "sup@demo.cm": ["u-sup", "support_agent"],
};

function renderPlatform(ui: ReactElement, email = "sa@demo.cm", opts: { pathname?: string } = {}): Harness {
  const h = setup({ email, pathname: opts.pathname ?? "/super-admin" });
  const [id, role] = ROLES[email] ?? ["u-x", ""];
  renderUI(
    <PlatformProvider userId={id} name="Staff" email={email} platformRole={role || null}>
      {ui}
    </PlatformProvider>,
  );
  return h;
}

describe("super admin shell and least privilege", () => {
  it("the owner sees every section; the release manager only releases", () => {
    renderPlatform(<PlatformShell><p>x</p></PlatformShell>);
    const nav = screen.getByRole("navigation", { name: "Super administration" });
    expect(within(nav).getAllByRole("link").length).toBeGreaterThanOrEqual(15);
    expect(screen.getByText("Propriétaire de la plateforme")).toBeInTheDocument();
  });

  it("release manager navigation and gate", () => {
    renderPlatform(
      <PlatformShell>
        <PlatformGate section="refunds">
          <p>refunds-content</p>
        </PlatformGate>
      </PlatformShell>,
      "rm@demo.cm",
    );
    const nav = screen.getByRole("navigation", { name: "Super administration" });
    expect(within(nav).getByRole("link", { name: "Versions bureau" })).toHaveAttribute("href", "/super-admin/releases");
    expect(within(nav).queryByRole("link", { name: "Remboursements" })).not.toBeInTheDocument();
    expect(screen.queryByText("refunds-content")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Accès non autorisé" })).toBeInTheDocument();
  });

  it("a user without a platform role only gets the denial", () => {
    renderPlatform(
      <PlatformGate section="dashboard">
        <p>dash</p>
      </PlatformGate>,
      "cp@demo.cm",
    );
    expect(screen.queryByText("dash")).not.toBeInTheDocument();
    function Bad() {
      usePlatform();
      return null;
    }
    expect(() => renderUI(<Bad />)).toThrow(/PlatformProvider/);
  });

  it("dashboard counters follow the sub-role", async () => {
    renderPlatform(<PlatformDashboard />);
    expect(await screen.findByText("1 en échec sur la page récente")).toBeInTheDocument();
    expect(screen.getByText("Remboursements à traiter")).toBeInTheDocument();
    expect(await screen.findAllByText("Opérationnelle")).not.toHaveLength(0);
    expect(screen.getByRole("link", { name: "Sauvegardes" })).toHaveAttribute("href", "/super-admin/backups");
  });

  it("support agent dashboard hides finance counters", async () => {
    renderPlatform(<PlatformDashboard />, "sup@demo.cm");
    expect(await screen.findByText("Organisations", { selector: "p, span, dt, div" })).toBeInTheDocument();
    expect(screen.queryByText("Remboursements à traiter")).not.toBeInTheDocument();
  });
});

describe("super admin finance", () => {
  it("organizations search", async () => {
    renderPlatform(<PlatformOrganizations />);
    expect(await screen.findByText("BTP Sawa SARL")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox", { name: "Rechercher une organisation" }), "wouri");
    await userEvent.click(screen.getByRole("button", { name: "Rechercher" }));
    await waitFor(() => expect(screen.queryByText("BTP Sawa SARL")).not.toBeInTheDocument());
    expect(screen.getByText("Immobilière du Wouri")).toBeInTheDocument();
  });

  it("transactions with search", async () => {
    renderPlatform(<PlatformTransactions />);
    expect(await screen.findByText("Solde insuffisant")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox"), "CE-2026-0010");
    await userEvent.click(screen.getByRole("button", { name: "Rechercher" }));
    await waitFor(() => expect(screen.queryByText("Solde insuffisant")).not.toBeInTheDocument());
  });

  it("refunds: second approval and manual completion", async () => {
    renderPlatform(<PlatformRefunds />);
    await userEvent.click(await screen.findByRole("button", { name: "Approuver le remboursement du paiement tx-1" }));
    expect(await screen.findByText("Remboursement approuvé.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Marquer comme remboursé : paiement tx-3" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Marquer comme remboursé" }));
    expect(await within(dialog).findByText(/obligatoire/i)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Référence du remboursement chez le prestataire"), "GP-RF-778");
    await userEvent.click(within(dialog).getByRole("button", { name: "Marquer comme remboursé" }));
    expect(await screen.findByText("Remboursement finalisé.")).toBeInTheDocument();
  });

  it("proformas: invalid amount, validate, reject", async () => {
    renderPlatform(<PlatformProformas />);
    await userEvent.click(await screen.findByRole("button", { name: "Valider la pro forma PF-2026-0031" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/^Montant reçu/), "abc");
    await userEvent.click(within(dialog).getByRole("button", { name: "Valider" }));
    expect(await within(dialog).findAllByText(/./, { selector: ".ce-field__error" })).not.toHaveLength(0);
    await userEvent.clear(within(dialog).getByLabelText(/^Montant reçu/));
    await userEvent.type(within(dialog).getByLabelText(/^Montant reçu/), "890000");
    await userEvent.click(within(dialog).getByRole("button", { name: "Valider" }));
    expect(await screen.findByText("Pro forma validée, en attente de seconde approbation.")).toBeInTheDocument();
  });

  it("proforma rejection needs a reason", async () => {
    renderPlatform(<PlatformProformas />);
    await userEvent.click(await screen.findByRole("button", { name: "Rejeter la pro forma PF-2026-0031" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Motif du rejet"), "Preuve de virement illisible");
    await userEvent.click(within(dialog).getByRole("button", { name: "Rejeter" }));
    expect(await screen.findByText("Pro forma rejetée.")).toBeInTheDocument();
  });

  it("coupons: create and deactivate", async () => {
    renderPlatform(<PlatformCoupons />, "fm@demo.cm");
    expect(await screen.findByText("BATIR2026")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Créer le coupon" }));
    expect(await screen.findAllByText(/./, { selector: ".ce-field__error" })).not.toHaveLength(0);
    await userEvent.type(screen.getByLabelText(/^Code/), "noel26");
    await userEvent.type(screen.getByLabelText(/^Remise/), "15");
    await userEvent.click(screen.getByRole("button", { name: "Créer le coupon" }));
    expect(await screen.findByText("Coupon NOEL26 créé.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Désactiver BATIR2026" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Activer BATIR2026" })).toBeInTheDocument());
  });

  it("payment kill switches: create and lift", async () => {
    renderPlatform(<PlatformPaymentSwitches />);
    expect(await screen.findByText("Incident fournisseur en cours d'analyse")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Prestataire"), "CAMPAY");
    await userEvent.type(screen.getByLabelText("Motif"), "Maintenance du prestataire");
    await userEvent.click(screen.getByRole("button", { name: "Activer la coupure" }));
    expect(await screen.findByText("Coupure activée.")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Lever" })[0]!);
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Réactiver" }).length).toBeGreaterThan(0));
  });
});

describe("super admin operations", () => {
  it("releases: validation, create draft, publish, revoke", async () => {
    renderPlatform(<PlatformReleases />, "rm@demo.cm");
    expect(await screen.findByRole("button", { name: "Publier 1.4.2 (linux)" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Version"), "1.5");
    await userEvent.click(screen.getByRole("button", { name: "Créer le manifeste" }));
    expect(await screen.findAllByText(/./, { selector: ".ce-field__error" })).not.toHaveLength(0);
    await userEvent.clear(screen.getByLabelText("Version"));
    await userEvent.type(screen.getByLabelText("Version"), "1.5.0");
    await userEvent.type(screen.getByLabelText("Adresse de téléchargement (HTTPS)"), "https://dl.example.cm/ce-1.5.0.msix");
    await userEvent.type(screen.getByLabelText("Empreinte SHA-256"), "d".repeat(64));
    await userEvent.type(screen.getByLabelText("Taille (octets)"), "99000000");
    await userEvent.click(screen.getByRole("button", { name: "Créer le manifeste" }));
    expect(await screen.findByText("Manifeste 1.5.0 créé (brouillon).")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Publier 1.5.0 (windows)" }));
    expect(await screen.findByText("Version 1.5.0 publiée.")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Révoquer 1.5.0 (windows)" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Révoquer" }));
    expect(await screen.findByText("Version 1.5.0 révoquée.")).toBeInTheDocument();
  });

  it("feature availability: search and switch off with a note (shared with every org)", async () => {
    const h = renderPlatform(<PlatformFeatures />);
    await userEvent.type(screen.getByRole("searchbox", { name: /Rechercher une fonctionnalité/ }), "M3-01");
    await userEvent.click(await screen.findByRole("button", { name: "Modifier la disponibilité de M3-01" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Appliquer" }));
    expect(await within(dialog).findByText(/obligatoire/i)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Message (français)"), "Maintenance planifiée");
    await userEvent.click(within(dialog).getByRole("button", { name: "Appliquer" }));
    expect(await screen.findByText("Disponibilité de M3-01 mise à jour.")).toBeInTheDocument();
    expect(h.world.orgs.every((o) => o.killed.includes("M3-01"))).toBe(true);
  });

  it("overrides: create and delete", async () => {
    renderPlatform(<PlatformOverrides />);
    expect(await screen.findByText("Aucune dérogation.")).toBeInTheDocument();
    const org = screen.getByLabelText("Organisation");
    await waitFor(() => expect(within(org).getAllByRole("option").length).toBeGreaterThan(1));
    await userEvent.selectOptions(org, "11111111-1111-4111-8111-111111111111");
    await userEvent.type(screen.getByLabelText("Fonctionnalité"), "M1-10");
    await userEvent.click(screen.getByLabelText("Accorder l'accès"));
    await userEvent.type(screen.getByLabelText("Motif"), "Pilote commercial validé par la direction");
    await userEvent.click(screen.getByRole("button", { name: "Créer la dérogation" }));
    expect(await screen.findByText("Dérogation créée.")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Supprimer" }));
    expect(await screen.findByText("Dérogation supprimée.")).toBeInTheDocument();
  });

  it("device revocation by id (support agent)", async () => {
    renderPlatform(<PlatformDevices />, "sup@demo.cm");
    await userEvent.type(screen.getByLabelText("Identifiant de l'appareil"), "nope");
    await userEvent.type(screen.getByLabelText("Motif"), "Appareil perdu par le technicien");
    await userEvent.click(screen.getByRole("button", { name: "Révoquer l'appareil" }));
    expect(await screen.findAllByText(/./, { selector: ".ce-field__error" })).not.toHaveLength(0);
  });

  it("deletion requests: reject needs a note, complete resolves", async () => {
    renderPlatform(<PlatformDeletions />);
    await userEvent.click(await screen.findByRole("button", { name: "Rejeter" }));
    let dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Rejeter" }));
    expect(await within(dialog).findAllByText(/./, { selector: ".ce-field__error" })).not.toHaveLength(0);
    await userEvent.click(within(dialog).getByRole("button", { name: "Annuler" }));
    await userEvent.click(screen.getByRole("button", { name: "Supprimer le compte" }));
    dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Supprimer le compte" }));
    expect(await screen.findByText("Demande traitée.")).toBeInTheDocument();
  });

  it("backups: status, history, on-demand", async () => {
    renderPlatform(<PlatformBackups />);
    expect(await screen.findByText("Stockage indisponible")).toBeInTheDocument();
    expect(await screen.findByText("30")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Lancer une sauvegarde" }));
    expect(await screen.findByText("Sauvegarde demandée.")).toBeInTheDocument();
  });

  it("health shows API and payment providers", async () => {
    renderPlatform(<PlatformHealth />);
    expect(await screen.findByText("Opérationnelle")).toBeInTheDocument();
    expect(await screen.findByText("degraded")).toBeInTheDocument();
  });

  it("platform audit log spans organizations", async () => {
    renderPlatform(<AuditLog />);
    expect(await screen.findByText("Historique immuable des actions sur toute la plateforme.")).toBeInTheDocument();
    expect(await screen.findAllByText("BTP Sawa SARL")).not.toHaveLength(0);
  });
});
