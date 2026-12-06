import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/errors";
import { LoginForm } from "@/presentation/auth/login-form";
import { RegisterForm } from "@/presentation/auth/register-form";
import { ResetConfirmForm, ResetRequestForm } from "@/presentation/auth/reset-forms";
import { safeNext } from "@/presentation/auth/safe-next";
import { VerifyEmail } from "@/presentation/auth/verify-email";
import { PricingTable } from "@/presentation/public/pricing-table";
import { renderUI, setup } from "../harness";

const fail = (code: string, kind: DomainError["kind"] = "unauthenticated", status = 401) => new DomainError({ kind, status, code, message: code });

describe("safeNext", () => {
  it("keeps same-site paths only and strips the locale", () => {
    expect(safeNext("/fr/account")).toBe("/account");
    expect(safeNext("/en")).toBe("/workspace");
    expect(safeNext("//evil.example.com")).toBe("/workspace");
    expect(safeNext("https://evil")).toBe("/workspace");
    expect(safeNext("/\\evil")).toBe("/workspace");
    expect(safeNext(null, "/x")).toBe("/x");
  });
});

describe("LoginForm", () => {
  it("signs in and goes to the requested page", async () => {
    const login = vi.fn(async () => ({ kind: "signed_in" as const, user: {} as never }));
    const h = setup({ search: "next=%2Ffr%2Faccount&reason=expired", override: { auth: { ...setup().container.auth, login } } });
    renderUI(<LoginForm />);
    expect(screen.getByText("Votre session a expiré. Reconnectez-vous.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Adresse e-mail"), " cp@demo.cm ");
    await userEvent.type(screen.getByLabelText("Mot de passe"), "pw");
    await userEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    await waitFor(() => expect(h.router.replace).toHaveBeenCalledWith("/account"));
    expect(login).toHaveBeenCalledWith("cp@demo.cm", "pw");
  });

  it("handles the MFA step, resend and errors", async () => {
    const base = setup().container.auth;
    const verifyMfa = vi.fn().mockRejectedValueOnce(fail("INVALID_MFA_CODE", "validation", 400)).mockResolvedValue({ kind: "signed_in", user: {} });
    const resendMfa = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(fail("MFA_CHALLENGE_EXPIRED", "validation", 400));
    const h = setup({ override: { auth: { ...base, login: vi.fn(async () => ({ kind: "mfa_required" as const, challenge: "ch", method: "email" })), verifyMfa, resendMfa } } });
    renderUI(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Adresse e-mail"), "mfa@demo.cm");
    await userEvent.type(screen.getByLabelText("Mot de passe"), "pw");
    await userEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(await screen.findByText("Saisissez le code envoyé à votre adresse e-mail.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Renvoyer le code" }));
    expect(await screen.findByText("Un nouveau code a été envoyé.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Renvoyer le code" }));
    expect(await screen.findByText("Le code a expiré. Reconnectez-vous.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Code de vérification"), "000 000");
    await userEvent.click(screen.getByRole("button", { name: "Vérifier" }));
    expect(await screen.findByText("Code de vérification incorrect.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Vérifier" }));
    await waitFor(() => expect(h.router.replace).toHaveBeenCalledWith("/workspace"));
    expect(verifyMfa).toHaveBeenLastCalledWith("ch", "000000");
  });

  it.each([
    [fail("INVALID_CREDENTIALS"), "Adresse e-mail ou mot de passe incorrect."],
    [fail("SOMETHING", "rate_limited", 429), "Trop de tentatives. Patientez avant de réessayer."],
    [fail("OTHER", "validation", 400), "Adresse e-mail ou mot de passe incorrect."],
    [fail("NETWORK", "network", 0), "Le serveur est injoignable. Vérifiez votre connexion."],
    [fail("BOOM", "server", 500), "BOOM"],
    [new Error("x"), "La connexion a échoué. Réessayez."],
  ])("shows a clear message for %s", async (error, text) => {
    setup({ override: { auth: { ...setup().container.auth, login: vi.fn(async () => { throw error; }) } } });
    renderUI(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Adresse e-mail"), "a@b.c");
    await userEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });

  it("can go back from the MFA step", async () => {
    setup({ override: { auth: { ...setup().container.auth, login: vi.fn(async () => ({ kind: "mfa_required" as const, challenge: "c", method: "totp" })) } } });
    renderUI(<LoginForm />);
    await userEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(await screen.findByText(/application d'authentification/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retour" }));
    expect(screen.getByLabelText("Adresse e-mail")).toBeInTheDocument();
  });
});

describe("RegisterForm", () => {
  it("validates, shows server field errors, then confirms", async () => {
    setup();
    renderUI(<RegisterForm />);
    await userEvent.type(screen.getByLabelText("Adresse e-mail"), "bad");
    await userEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(await screen.findByText("Adresse e-mail invalide.")).toBeInTheDocument();
    expect(screen.getByText("Vous devez accepter les conditions.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Adresse e-mail"));
    await userEvent.type(screen.getByLabelText("Adresse e-mail"), "taken@demo.cm");
    await userEvent.type(screen.getByLabelText("Mot de passe", { exact: true }), "Long-enough-pass1");
    await userEvent.type(screen.getByLabelText("Confirmer le mot de passe"), "Long-enough-pass1");
    await userEvent.type(screen.getByLabelText("Prénom"), "Ada");
    await userEvent.selectOptions(screen.getByLabelText("Langue préférée"), "en");
    await userEvent.click(screen.getByLabelText(/J'accepte le CLUF/));
    await userEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(await screen.findByText("Un compte existe déjà avec cette adresse.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Adresse e-mail"));
    await userEvent.type(screen.getByLabelText("Adresse e-mail"), "ok@demo.cm");
    await userEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(await screen.findByText("Un lien de confirmation a été envoyé à ok@demo.cm.")).toBeInTheDocument();
  });

  it("falls back to a generic error", async () => {
    setup({ override: { auth: { ...setup().container.auth, register: vi.fn(async () => { throw new Error("x"); }) } } });
    renderUI(<RegisterForm />);
    await userEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(await screen.findByText("L'inscription a échoué. Réessayez.")).toBeInTheDocument();
  });
});

describe("e-mail verification and password reset", () => {
  it("verifies a token and offers to resend otherwise", async () => {
    setup({ search: "token=good-token" });
    renderUI(<VerifyEmail />);
    expect(await screen.findByText("Adresse e-mail confirmée.")).toBeInTheDocument();
  });

  it("resends a verification link when the token is missing", async () => {
    const h = setup();
    renderUI(<VerifyEmail />);
    await userEvent.type(screen.getByLabelText("Adresse e-mail"), "x@demo.cm");
    await userEvent.click(screen.getByRole("button", { name: "Renvoyer le lien" }));
    expect(await screen.findByText(/Si un compte existe/)).toBeInTheDocument();
    expect(h.calls.at(-1)?.path).toBe("/api/v1/auth/resend-verification/");
  });

  it("requests and confirms a reset", async () => {
    setup();
    renderUI(<ResetRequestForm />);
    await userEvent.type(screen.getByLabelText("Adresse e-mail"), "cp@demo.cm");
    await userEvent.click(screen.getByRole("button", { name: "Envoyer le lien" }));
    expect(await screen.findByText(/Si un compte existe/)).toBeInTheDocument();
  });

  it("confirm form maps field errors and success", async () => {
    setup({ search: "token=bad" });
    const { unmount } = renderUI(<ResetConfirmForm />);
    await userEvent.type(screen.getByLabelText("Nouveau mot de passe"), "a");
    await userEvent.type(screen.getByLabelText("Confirmer le mot de passe"), "b");
    await userEvent.click(screen.getByRole("button", { name: "Modifier le mot de passe" }));
    expect(await screen.findByText("Les mots de passe ne correspondent pas.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Confirmer le mot de passe"));
    await userEvent.type(screen.getByLabelText("Confirmer le mot de passe"), "a");
    await userEvent.click(screen.getByRole("button", { name: "Modifier le mot de passe" }));
    expect(await screen.findByText("Lien invalide.")).toBeInTheDocument();
    unmount();
    setup({ search: "token=good-token" });
    renderUI(<ResetConfirmForm />);
    await userEvent.type(screen.getByLabelText("Nouveau mot de passe"), "a");
    await userEvent.type(screen.getByLabelText("Confirmer le mot de passe"), "a");
    await userEvent.click(screen.getByRole("button", { name: "Modifier le mot de passe" }));
    expect(await screen.findByText("Mot de passe modifié.")).toBeInTheDocument();
  });
});

describe("PricingTable", () => {
  it("switches cycle and shows quoted plans", async () => {
    setup();
    const plans = await setup().container.catalog.plans();
    renderUI(<PricingTable plans={plans} />);
    expect(screen.getAllByText("Sur devis").length).toBeGreaterThan(0);
    expect(document.body.textContent).toContain("75 000 XAF");
    expect(document.querySelector(".ce-pricing")).toHaveAttribute("data-cycle", "MONTHLY");
    await userEvent.click(screen.getByLabelText("Annuel"));
    expect(document.querySelector(".ce-pricing")).toHaveAttribute("data-cycle", "YEARLY");
    expect(document.body.textContent).toContain("750 000 XAF");
    expect(screen.getAllByText(/Illimité/).length).toBeGreaterThan(0);
  });
});
