import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminGate } from "@/presentation/admin/admin-gate";
import { AuditLog } from "@/presentation/admin/audit-log";
import { AdminBilling } from "@/presentation/admin/billing";
import { AdminDevices } from "@/presentation/admin/devices";
import { AdminInvitations } from "@/presentation/admin/invitations";
import { AdminMembers } from "@/presentation/admin/members";
import { AdminOverview } from "@/presentation/admin/overview";
import { AdminProfile } from "@/presentation/admin/profile";
import { AdminRoles } from "@/presentation/admin/roles";
import { AdminSecurity } from "@/presentation/admin/security";
import { AdminShell } from "@/presentation/shells/admin-shell";
import { ORG_SAWA, renderInWorkspace, setup } from "../harness";

const ao = () => setup({ email: "ao@demo.cm", pathname: `/admin/${ORG_SAWA}/members` });

describe("admin console (AO)", () => {
  it("shell lists the admin sections and the gate refuses non-AO roles", () => {
    const h = ao();
    const { unmount } = renderInWorkspace(
      <AdminShell>
        <AdminGate>
          <p>admin-content</p>
        </AdminGate>
      </AdminShell>,
      h,
    );
    const nav = screen.getByRole("navigation", { name: "Administration de l'organisation" });
    expect(within(nav).getByRole("link", { name: "Membres et sièges" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Journal d'audit" })).toBeInTheDocument();
    expect(screen.getByText("admin-content")).toBeInTheDocument();
    unmount();
    const cp = setup({ email: "cp@demo.cm" });
    renderInWorkspace(
      <AdminGate>
        <p>admin-content</p>
      </AdminGate>,
      cp,
    );
    expect(screen.queryByText("admin-content")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Accès non autorisé" })).toBeInTheDocument();
  });

  it("overview shows subscription, usage and shortcuts", async () => {
    const h = ao();
    renderInWorkspace(<AdminOverview />, h);
    expect(await screen.findByText("Professionnel")).toBeInTheDocument();
    expect(await screen.findByText("Limite atteinte")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Gérer les membres" })).toHaveAttribute("href", expect.stringContaining("/members"));
  });

  it("members: role change, concurrent-change conflict with reload, removal", async () => {
    const h = ao();
    renderInWorkspace(<AdminMembers />, h);
    const select = await screen.findByRole("combobox", { name: "Rôle de ing@demo.cm" });
    expect(screen.getByText("Propriétaire de facturation")).toBeInTheDocument();
    await userEvent.selectOptions(select, "CP");
    const row = select.closest("tr")!;
    await userEvent.click(within(row).getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Rôle de Inès Ngono enregistré.")).toBeInTheDocument();

    // Someone else (desktop app) changes FIN's membership after our read: version bump.
    const fin = h.world.rows[`members:${ORG_SAWA}`]!.find((m) => (m.user as { email: string }).email === "fin@demo.cm")!;
    fin.version = 5;
    const finSelect = screen.getByRole("combobox", { name: "Rôle de fin@demo.cm" });
    await userEvent.selectOptions(finSelect, "DOC");
    await userEvent.click(within(finSelect.closest("tr")!).getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Modification concurrente")).toBeInTheDocument();
    expect(screen.getByText("Version actuelle sur le serveur : 5")).toBeInTheDocument();
    expect(fin.role).toMatchObject({ key: "FIN" });
    await userEvent.click(screen.getByRole("button", { name: "Recharger la dernière version" }));
    await waitFor(() => expect(screen.queryByText("Modification concurrente")).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "Retirer tec@demo.cm" }));
    await userEvent.click(screen.getByRole("button", { name: "Retirer le membre" }));
    expect(await screen.findByText("Membre retiré.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("combobox", { name: "Rôle de tec@demo.cm" })).not.toBeInTheDocument());

    await userEvent.type(screen.getByRole("searchbox", { name: "Rechercher un membre" }), "ngono");
    await userEvent.click(screen.getByRole("button", { name: "Rechercher" }));
    await waitFor(() => expect(screen.queryByRole("combobox", { name: "Rôle de fin@demo.cm" })).not.toBeInTheDocument());
  });

  it("invitations: validation, send, revoke", async () => {
    const h = ao();
    renderInWorkspace(<AdminInvitations />, h);
    await userEvent.click(await screen.findByRole("button", { name: "Envoyer l'invitation" }));
    expect(await screen.findAllByText(/adresse e-mail valide|obligatoire/i)).not.toHaveLength(0);
    await userEvent.type(screen.getByLabelText("Adresse e-mail"), "nouveau@example.cm");
    await userEvent.selectOptions(screen.getByLabelText("Rôle"), "ING");
    await userEvent.click(screen.getByRole("button", { name: "Envoyer l'invitation" }));
    expect(await screen.findByText("Invitation envoyée à nouveau@example.cm.")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Révoquer l'invitation de nouveau@example.cm" }));
    expect(await screen.findByText("Invitation révoquée.")).toBeInTheDocument();
  });

  it("roles: custom role creation is a plan denial on Professionnel, allowed on Entreprise", async () => {
    const h = ao();
    const { unmount } = renderInWorkspace(<AdminRoles />, h);
    expect(await screen.findByRole("table", { name: "Rôles disponibles" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Non inclus dans votre abonnement" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Créer le rôle" })).not.toBeInTheDocument();
    unmount();
    h.world.orgs[0]!.plan = "PLAN_ENTREPRISE";
    renderInWorkspace(<AdminRoles />, h);
    await userEvent.type(await screen.findByLabelText(/^Clé/), "Bad Key");
    await userEvent.type(screen.getByLabelText(/^Nom/), "X");
    await userEvent.click(screen.getByRole("button", { name: "Créer le rôle" }));
    expect(await screen.findByText(/Minuscules|invalide/i, { selector: ".ce-field__error, [id$='-error'], p, span" })).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText(/^Clé/));
    await userEvent.type(screen.getByLabelText(/^Clé/), "site_lead");
    await userEvent.click(screen.getByRole("button", { name: "Créer le rôle" }));
    expect(await screen.findByText("Rôle « X » créé.")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Supprimer le rôle X" }));
    expect(await screen.findByText("Rôle supprimé.")).toBeInTheDocument();
  });

  it("security policy saves and shows range errors", async () => {
    const h = ao();
    renderInWorkspace(<AdminSecurity />, h);
    const ttl = await screen.findByLabelText(/^Durée de session/);
    expect(ttl).toHaveValue(12);
    await userEvent.clear(ttl);
    await userEvent.type(ttl, "0");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer la politique" }));
    expect(await screen.findByText(/720/, { selector: ".ce-field__error, p, span" })).toBeInTheDocument();
    await userEvent.clear(ttl);
    await userEvent.type(ttl, "8");
    await userEvent.click(screen.getByLabelText("Exiger la double authentification"));
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer la politique" }));
    expect(await screen.findByText("Politique de sécurité enregistrée.")).toBeInTheDocument();
  });

  it("devices: revoke with a reason", async () => {
    const h = ao();
    renderInWorkspace(<AdminDevices />, h);
    await userEvent.click(await screen.findByRole("button", { name: "Révoquer l'appareil PC-CHANTIER-01" }));
    await userEvent.type(screen.getByLabelText("Motif"), "Poste volé sur le chantier");
    await userEvent.click(screen.getByRole("button", { name: "Révoquer l'appareil" }));
    expect(await screen.findByText("Appareil PC-CHANTIER-01 révoqué.")).toBeInTheDocument();
  });

  it("profile saves and reports invalid email", async () => {
    const h = ao();
    renderInWorkspace(<AdminProfile />, h);
    const email = await screen.findByLabelText("E-mail de contact");
    await userEvent.clear(email);
    await userEvent.type(email, "bad");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Saisissez une adresse e-mail valide.")).toBeInTheDocument();
    await userEvent.clear(email);
    await userEvent.type(email, "direction@sawa.cm");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Profil enregistré.")).toBeInTheDocument();
  });

  it("audit log filters", async () => {
    const h = ao();
    renderInWorkspace(<AuditLog orgId={ORG_SAWA} />, h);
    expect(await screen.findByText("user.login")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Action"), "project");
    await userEvent.click(screen.getByRole("button", { name: "Filtrer" }));
    await waitFor(() => expect(screen.queryByText("user.login")).not.toBeInTheDocument());
    expect(screen.getByText("project.updated")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Réinitialiser" }));
    expect(await screen.findByText("user.login")).toBeInTheDocument();
  });
});

describe("admin billing", () => {
  const original = window.location;
  afterEach(() => {
    Object.defineProperty(window, "location", { value: original, configurable: true });
  });

  it("quote, hosted checkout redirect, downgrade schedule and cancel", async () => {
    const assign = vi.fn();
    Object.defineProperty(window, "location", { value: { ...original, assign }, configurable: true });
    const h = ao();
    renderInWorkspace(<AdminBilling />, h);
    expect(await screen.findByRole("table", { name: "Factures d'abonnement" })).toBeInTheDocument();
    const plan = await screen.findByLabelText("Nouvelle offre");
    await waitFor(() => expect(within(plan).getAllByRole("option").length).toBeGreaterThan(2));
    await userEvent.selectOptions(plan, "PLAN_ENTREPRISE");
    await userEvent.click(screen.getByRole("button", { name: "Voir le devis" }));
    expect(await screen.findByRole("region", { name: "Devis" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Numéro mobile money"), "+237699000000");
    await userEvent.click(screen.getByRole("button", { name: "Payer et changer d'offre" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/checkout\.mock\.test\/pay\//)));

    await userEvent.selectOptions(plan, "PLAN_ESSENTIEL");
    await userEvent.click(screen.getByRole("button", { name: "Programmer la rétrogradation" }));
    expect(await screen.findByText("Rétrogradation programmée.")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Annuler ce changement" }));
    expect(await screen.findByText("Changement d'offre annulé.")).toBeInTheDocument();
  });

  it("shows the return notice after the provider redirect", async () => {
    const h = setup({ email: "ao@demo.cm", search: "checkout=return" });
    renderInWorkspace(<AdminBilling />, h);
    expect(await screen.findByText(/Retour du paiement/)).toBeInTheDocument();
  });
});
