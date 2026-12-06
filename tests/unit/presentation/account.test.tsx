import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AccountShell } from "@/presentation/account/account-shell";
import { AccountInvitations } from "@/presentation/account/invitations";
import { AccountNotifications } from "@/presentation/account/notifications";
import { AccountOverview } from "@/presentation/account/overview";
import { AccountPayments } from "@/presentation/account/payments";
import { AccountPrivacy } from "@/presentation/account/privacy";
import { AccountProfile } from "@/presentation/account/profile";
import { AccountSecurity } from "@/presentation/account/security";
import { renderUI, setup } from "../harness";

describe("account portal", () => {
  it("shell navigation and user menu sign-out", async () => {
    const h = setup({ pathname: "/account/profile" });
    renderUI(
      <AccountShell name="Chantal Mbarga" email="cp@demo.cm" isPlatformAdmin>
        <p>content</p>
      </AccountShell>,
    );
    expect(screen.getByRole("link", { name: "Profil" })).toHaveAttribute("aria-current", "page");
    await userEvent.click(screen.getByRole("button", { name: "Replier le menu" }));
    expect(screen.getByRole("button", { name: "Déplier le menu" })).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(screen.getByRole("button", { name: "Chantal Mbarga" }));
    expect(screen.getByRole("link", { name: "Super administration" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("link", { name: "Super administration" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Chantal Mbarga" }));
    await userEvent.click(screen.getByRole("button", { name: "Se déconnecter" }));
    await waitFor(() => expect(h.router.replace).toHaveBeenCalledWith("/login"));
  });

  it("overview shows identity and memberships", async () => {
    setup();
    renderUI(<AccountOverview />);
    expect(await screen.findByRole("heading", { name: "Chantal Mbarga" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "BTP Sawa SARL" })).toHaveAttribute("href", "/workspace/11111111-1111-4111-8111-111111111111");
    expect(screen.getByText("Activer la double authentification")).toBeInTheDocument();
  });

  it("overview without organization links to invitations", async () => {
    setup({ email: "new@demo.cm" });
    renderUI(<AccountOverview />);
    expect(await screen.findByText("Vous n'êtes membre d'aucune organisation.")).toBeInTheDocument();
  });

  it("profile saves and shows field errors", async () => {
    setup();
    renderUI(<AccountProfile />);
    const first = await screen.findByLabelText("Prénom");
    await userEvent.clear(first);
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Ce champ ne peut être vide.")).toBeInTheDocument();
    await userEvent.type(first, "Chantale");
    await userEvent.selectOptions(screen.getByLabelText("Fuseau horaire"), "UTC");
    await userEvent.selectOptions(screen.getByLabelText("Langue"), "en");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Profil enregistré.")).toBeInTheDocument();
  });

  it("security: TOTP and e-mail MFA setup, disable, sessions", async () => {
    const h = setup();
    renderUI(<AccountSecurity />);
    await userEvent.click(await screen.findByRole("button", { name: "Recevoir les codes par e-mail" }));
    expect(await screen.findByText("Un code a été envoyé à cp@demo.cm.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Annuler" }));
    await userEvent.click(screen.getByRole("button", { name: "Utiliser une application d'authentification" }));
    await userEvent.type(await screen.findByLabelText("Code"), "999999");
    await userEvent.click(screen.getByRole("button", { name: "Confirmer" }));
    expect(await screen.findByText("Code incorrect.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Code"));
    await userEvent.type(screen.getByLabelText("Code"), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Confirmer" }));
    expect(await screen.findByText("AAAA-1111")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Désactiver" }));
    const dialog = await screen.findByRole("dialog", { hidden: true });
    await userEvent.type(within(dialog).getByLabelText("Mot de passe"), "wrong");
    await userEvent.click(within(dialog).getByRole("button", { name: "Désactiver", hidden: true }));
    expect(await within(dialog).findByText("Code ou mot de passe invalide.")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Code"), "123456");
    await userEvent.click(within(dialog).getByRole("button", { name: "Désactiver", hidden: true }));
    await waitFor(() => expect(h.calls.some((c) => c.path === "/api/v1/auth/mfa/disable/" && c.body.code === "123456")).toBe(true));
    const table = await screen.findByRole("table", { name: "Sessions de connexion" });
    await userEvent.click(within(table).getAllByRole("button", { name: "Révoquer" })[0]!);
    await waitFor(() => expect(h.calls.some((c) => c.method === "DELETE" && c.path === "/api/v1/auth/sessions/s-1/")).toBe(true));
  });

  it("security: sign out everywhere", async () => {
    const h = setup();
    renderUI(<AccountSecurity />);
    await userEvent.click(await screen.findByRole("button", { name: "Déconnecter toutes les sessions" }));
    await waitFor(() => expect(h.router.replace).toHaveBeenCalledWith("/login"));
  });

  it("invitations can be accepted and declined", async () => {
    const h = setup({ email: "new@demo.cm" });
    renderUI(<AccountInvitations />);
    await userEvent.click(await screen.findByRole("button", { name: "Accepter" }));
    expect(await screen.findByText("Aucune invitation en attente.")).toBeInTheDocument();
    expect(h.world.people.find((p) => p.email === "new@demo.cm")?.memberships).toHaveLength(1);
  });

  it("invitation decline", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderUI(<AccountInvitations />);
    await userEvent.click(await screen.findByRole("button", { name: "Refuser" }));
    await waitFor(() => expect(h.calls.some((c) => c.path.endsWith("/decline/"))).toBe(true));
  });

  it("notification preferences validate the phone and save", async () => {
    setup();
    renderUI(<AccountNotifications />);
    expect(await screen.findByText("Ce navigateur ne prend pas en charge les notifications push.")).toBeInTheDocument();
    await userEvent.click(await screen.findByLabelText("SMS"));
    await userEvent.type(screen.getByLabelText("Numéro de téléphone"), "123");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText(/Numéro invalide/)).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Numéro de téléphone"));
    await userEvent.type(screen.getByLabelText("Numéro de téléphone"), "+237699000000");
    await userEvent.selectOptions(screen.getByLabelText("Résumé par e-mail"), "weekly");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Préférences enregistrées.")).toBeInTheDocument();
  });

  it("privacy: export, deletion request and cancel, activity pages", async () => {
    setup();
    renderUI(<AccountPrivacy />);
    await userEvent.click(await screen.findByRole("button", { name: "Demander l'export" }));
    expect(await screen.findByText("Demande enregistrée. Vous recevrez un e-mail.")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Demander la suppression" }));
    const dialog = await screen.findByRole("dialog", { hidden: true });
    await userEvent.type(within(dialog).getByLabelText("Motif (facultatif)"), "Fin de mission");
    await userEvent.click(within(dialog).getByRole("button", { name: "Envoyer la demande", hidden: true }));
    expect(await screen.findByText("Demande en cours")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Annuler la demande" }));
    expect(await screen.findByText("Dernière demande :")).toBeInTheDocument();
    expect(await screen.findByRole("table", { name: "Acceptations des textes légaux" })).toHaveTextContent("WEB");
    await userEvent.click(screen.getByRole("button", { name: "Suivant" }));
    expect(await screen.findByText("Page 2")).toBeInTheDocument();
  });

  it("payments list", async () => {
    setup();
    renderUI(<AccountPayments />);
    expect(await screen.findByText("INV-2026-0042")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();
  });
});
