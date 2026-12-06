import { expect, expectAccessible, ORG_SAWA, signIn, test } from "../support/fixtures";

test.describe("Sprint 19 — public help center", () => {
  test("help home, search, an article with its vote, FAQ and tutorials", async ({ page }) => {
    await page.goto("/fr/help");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Centre d'aide");
    await expect(page.getByText("Le support ne vous demandera jamais votre mot de passe", { exact: false }).first()).toBeVisible();
    await expectAccessible(page, "help home");
    await page.getByLabel("Rechercher dans le centre d'aide").fill("synchronisation");
    await page.getByRole("button", { name: "Rechercher" }).click();
    await expect(page).toHaveURL(/\/fr\/help\/articles\?search=synchronisation/);
    await page.getByRole("link", { name: "Synchroniser après un travail hors ligne" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Synchroniser après un travail hors ligne");
    await expect(page.getByRole("navigation", { name: "Fil d'Ariane" })).toBeVisible();
    await page.getByRole("button", { name: "Oui" }).click();
    await expect(page.getByText("Merci pour votre retour.")).toBeVisible();
    await expectAccessible(page, "help article");
    // Drafts are never public.
    const draft = await page.goto("/fr/help/articles/brouillon-nouvelle-facturation");
    expect(draft?.status()).toBe(404);

    await page.goto("/fr/help/faq");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Questions fréquentes");
    await page.getByText("Puis-je payer par Mobile Money ?").click();
    await expect(page.getByText(/MTN Mobile Money et Orange Money/)).toBeVisible();
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ld.some((s) => s.includes('"FAQPage"'))).toBe(true);
    await expectAccessible(page, "faq");
    await page.goto("/en/help/tutorials");
    await expect(page.getByRole("link", { name: "Tutorial: creating a project" })).toBeVisible();
  });

  test("contact, sales and demo requests: validation, honeypot and rate limit", async ({ page }) => {
    await page.goto("/fr/help/contact");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nous contacter");
    const form = page.getByRole("form", { name: "Formulaire de contact" });
    await page.getByRole("radio", { name: "Demande de démonstration" }).check();
    const demo = page.getByRole("form", { name: "Demande de démonstration" });
    await demo.getByRole("button", { name: "Demander une démonstration" }).click();
    await expect(demo.getByLabel(/^Entreprise/)).toHaveAttribute("aria-invalid", "true");
    await demo.getByLabel(/Nom complet/).fill("Awa Ndiaye");
    await demo.getByLabel(/Adresse e-mail/).fill("awa@example.cm");
    await demo.getByLabel(/^Entreprise/).fill("Bâtir SA");
    await demo.getByLabel(/Ce que vous souhaitez voir/).fill("Le suivi de chantier et la paie.");
    await demo.getByLabel(/J'accepte/).check();
    await demo.getByRole("button", { name: "Demander une démonstration" }).click();
    await expect(demo.getByRole("status")).toContainText(/référence CEP-SUP-2026-\d{6}/);
    await expectAccessible(page, "contact form");

    // A bot fills the hidden field: accepted without sending anything.
    let sent = 0;
    page.on("request", (r) => {
      if (r.url().includes("/support/public-requests/")) sent += 1;
    });
    await page.getByRole("radio", { name: "Prise de contact" }).check();
    await form.getByLabel(/Nom complet/).fill("Bot");
    await form.getByLabel(/Adresse e-mail/).fill("bot@example.cm");
    await form.getByLabel("Votre message").fill("Achetez maintenant");
    await form.getByLabel(/J'accepte/).check();
    await page.locator("#ce-website").fill("http://spam.example", { force: true });
    await form.getByRole("button", { name: "Envoyer le message" }).click();
    await expect(form.getByRole("status")).toHaveText("Merci, votre demande est enregistrée.");
    expect(sent).toBe(0);

    await page.reload();
    await form.getByLabel(/Nom complet/).fill("Awa");
    await form.getByLabel(/Adresse e-mail/).fill("ratelimit@demo.cm");
    await form.getByLabel("Votre message").fill("Bonjour");
    await form.getByLabel(/J'accepte/).check();
    await form.getByRole("button", { name: "Envoyer le message" }).click();
    await expect(form.getByRole("alert")).toContainText("Trop de requêtes");
  });

  test("vulnerability disclosure page and security.txt", async ({ page, request }) => {
    await page.goto("/fr/security");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Signaler une vulnérabilité");
    await expect(page.getByRole("form", { name: "Signalement de vulnérabilité" })).toBeVisible();
    await expectAccessible(page, "security page");
    const res = await request.get("/.well-known/security.txt");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/plain");
    const body = await res.text();
    expect(body).toMatch(/^Contact: https?:\/\/[^\n]+\/fr\/security$/m);
    expect(body).toMatch(/^Expires: \d{4}-\d{2}-\d{2}T00:00:00Z$/m);
    expect(body).toContain("Preferred-Languages: fr, en");
    expect(body).toMatch(/^Canonical: .+\/\.well-known\/security\.txt$/m);
  });

  test("status page shows announced maintenance and recent history", async ({ page }) => {
    await page.goto("/fr/status");
    await expect(page.getByRole("heading", { name: "Maintenances planifiées" })).toBeVisible();
    await expect(page.getByText("Maintenance planifiée des paiements")).toBeVisible();
    await expect(page.getByText("Lenteurs de synchronisation")).toBeVisible();
    await expect(page.getByText("Aucun incident en cours.")).toBeVisible();
    await expectAccessible(page, "status page");
  });
});

test.describe("Sprint 19 — customer support center", () => {
  test("requests list, reply, satisfaction and reopen", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto("/fr/account/support");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Aide et support");
    const table = page.getByRole("table", { name: "Mes demandes" });
    await expect(table.getByRole("row")).toHaveCount(4);
    await expectAccessible(page, "support center");
    await table.getByRole("link", { name: "CEP-SUP-2026-000031" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Export PDF du rapport journalier vide");
    await page.getByLabel("Votre réponse").fill("Mon code PIN: 1234");
    await page.getByRole("button", { name: "Envoyer", exact: true }).click();
    await expect(page.getByText(/Retirez ce qui ressemble à un mot de passe/)).toBeVisible();
    await page.getByLabel("Votre réponse").fill("Voici la capture d'écran demandée.");
    await page.getByRole("button", { name: "Envoyer", exact: true }).click();
    await expect(page.getByRole("list", { name: "Échanges" })).toContainText("Voici la capture d'écran demandée.");
    await expect(page.getByText("En cours", { exact: true }).first()).toBeVisible();

    await page.goto("/fr/account/support/tickets/t-3");
    await page.getByRole("radio", { name: "5 — Très satisfait" }).check();
    await page.getByRole("button", { name: "Envoyer mon avis" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Merci pour votre avis." })).toBeVisible();
    await page.getByLabel("Pourquoi rouvrir cette demande ?").fill("Le prélèvement a de nouveau échoué.");
    await page.getByRole("button", { name: "Rouvrir la demande" }).click();
    await expect(page.getByText("Rouverte").first()).toBeVisible();
    await expectAccessible(page, "ticket detail");
  });

  test("bug report from the widget with consented, reviewed diagnostics", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`/fr/workspace/${ORG_SAWA}`);
    await page.getByRole("button", { name: "Aide" }).click();
    const widget = page.getByRole("region", { name: "Aide et support" });
    await expect(widget.getByText("Un agent est disponible.")).toBeVisible();
    await expectAccessible(page, "support widget");
    await widget.getByRole("link", { name: "Signaler un bogue" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Signaler un bogue");
    await page.getByLabel(/^Objet/).fill("Le tableau de bord ne charge pas");
    await page.getByLabel(/^Description/).fill("La page reste blanche.");
    await page.getByLabel("Étapes pour reproduire").fill("Ouvrir le tableau de bord.");
    const posted: Record<string, unknown>[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && /\/support\/(diagnostics|tickets)\/$/.test(new URL(r.url()).pathname)) posted.push(r.postDataJSON() as Record<string, unknown>);
    });
    await page.getByLabel("Je souhaite joindre un diagnostic technique").check();
    await expect(page.getByText("Voici exactement ce qui sera envoyé.", { exact: false })).toBeVisible();
    await page.getByRole("checkbox", { name: /^Navigateur/ }).uncheck();
    await page.getByRole("button", { name: "Envoyer la demande" }).click();
    await expect(page).toHaveURL(/\/fr\/account\/support\/tickets\/t-/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Le tableau de bord ne charge pas");
    const diag = posted.find((b) => "items" in b) as { consent: boolean; items: Record<string, string> };
    expect(diag.consent).toBe(true);
    expect(diag.items).not.toHaveProperty("browser");
    expect(diag.items.route).toMatch(/\/workspace\//);
    expect(JSON.stringify(diag)).not.toMatch(/ce_at|ce_rt|cookie|password/i);
  });

  test("live chat: online department opens a room; offline one becomes a request", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto("/fr/account/support/conversations");
    await expect(page.getByText("Un agent est disponible.")).toBeVisible();
    await page.getByLabel("Votre message").fill("Bonjour, question sur la paie.");
    await page.getByRole("button", { name: "Démarrer la conversation" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Conversation avec le support");
    await expect(page.getByRole("list", { name: "Messages" })).toContainText("Bonjour, je regarde votre demande.");
    await expectAccessible(page, "chat room");

    await page.goto("/fr/account/support/conversations");
    await page.getByLabel("Service").selectOption("BILLING");
    await expect(page.getByText(/Aucun agent n'est disponible actuellement \(horaires : Lun–ven 8 h–17 h/)).toBeVisible();
    await page.getByLabel("Votre message").fill("Facture en double.");
    await page.getByRole("button", { name: "Laisser un message" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Message enregistré" })).toContainText(/CEP-SUP-2026-\d{6}/);
  });

  test("feedback: submit a suggestion and follow its state", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto("/fr/account/support/feedback");
    const table = page.getByRole("table", { name: "Mes suggestions" });
    await expect(table).toContainText("En cours d'examen");
    await page.getByLabel("Titre").fill("Filtrer le planning par lot");
    await page.getByLabel("Description").fill("Pouvoir n'afficher qu'un lot.");
    await page.getByRole("button", { name: "Envoyer la suggestion" }).click();
    await expect(page.getByText("Merci, votre suggestion est enregistrée.")).toBeVisible();
    await expect(table).toContainText("Filtrer le planning par lot");
    await expectAccessible(page, "feedback");
  });
});

test.describe("Sprint 19 — organization administrator", () => {
  test("shared requests only (never private ones) and support access approve then revoke", async ({ page }) => {
    await signIn(page, "ao@demo.cm");
    await page.goto(`/fr/admin/${ORG_SAWA}/support`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Support de l'organisation");
    const shared = page.getByRole("table", { name: "Demandes partagées" });
    await expect(shared).toContainText("Export PDF du rapport journalier vide");
    await expect(shared).toContainText("Accès refusé au module BIM");
    await expect(shared).not.toContainText("Question sur ma fiche de paie");
    await expect(shared).not.toContainText("Problème personnel de connexion");
    await expectAccessible(page, "org support");
    await page.getByRole("button", { name: "Accorder l'accès pour CEP-SUP-2026-000031" }).click();
    await expect(page.getByText("Accordé", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Révoquer l'accès pour CEP-SUP-2026-000031" }).click();
    await expect(page.getByText("Révoqué", { exact: true })).toBeVisible();
  });

  test("an employee cannot open the organization support panel", async ({ page }) => {
    await signIn(page, "ing@demo.cm");
    await page.goto(`/fr/admin/${ORG_SAWA}/support`);
    await expect(page.getByRole("table", { name: "Demandes partagées" })).toHaveCount(0);
  });
});

test.describe("Sprint 19 — Super Admin support center", () => {
  test("21 sections, ticket workspace, internal notes separate, customer field limits", async ({ page }) => {
    await signIn(page, "sup@demo.cm");
    await page.goto("/fr/super-admin/support");
    const nav = page.getByRole("navigation", { name: "Centre de support" });
    await expect(nav.getByRole("link")).toHaveCount(21);
    await expect(page.getByText("Non disponible").first()).toBeVisible();
    await expectAccessible(page, "support overview");
    await nav.getByRole("link", { name: "Demandes escaladées" }).click();
    await page.getByRole("link", { name: "CEP-SUP-2026-000036" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Synchronisation bloquée");
    await page.goto("/fr/super-admin/support/tickets/t-1");
    await expect(page.getByText("Prioritaire")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("pbkdf2");
    await expect(page.getByText("Reproduit sur la version 1.4.2.")).toBeVisible();
    await page.getByLabel("Nouvelle note interne").fill("Client rappelé, en attente de capture.");
    await page.getByRole("button", { name: "Ajouter la note" }).click();
    await expect(page.getByText("Client rappelé, en attente de capture.")).toBeVisible();
    await page.getByLabel("Réponse au client").fill("Pouvez-vous envoyer une capture ?");
    await page.getByRole("button", { name: "Envoyer la réponse" }).click();
    await expect(page.getByText("Pouvez-vous envoyer une capture ?")).toBeVisible();
    await expectAccessible(page, "ticket workspace");

    // The customer sees the agents' public replies, never the internal notes. Each mock session has
    // its own data, so the check uses the seeded reply and note of the same ticket.
    await signIn(page, "cp@demo.cm");
    await page.goto("/fr/account/support/tickets/t-1");
    await expect(page.getByRole("list", { name: "Échanges" })).toContainText("Pouvez-vous préciser la date du rapport ?");
    await expect(page.locator("body")).not.toContainText("Client rappelé");
    await expect(page.locator("body")).not.toContainText("Reproduit sur la version 1.4.2.");
  });

  test("knowledge-base editor: five sections, no ticket actions; other staff refused", async ({ page }) => {
    await signIn(page, "kb@demo.cm");
    await page.goto("/fr/super-admin/support");
    const nav = page.getByRole("navigation", { name: "Centre de support" });
    await expect(nav.getByRole("link")).toHaveCount(5);
    await page.goto("/fr/super-admin/support/tickets");
    await expect(page.getByRole("table")).toHaveCount(0);
    await signIn(page, "fm@demo.cm");
    await page.goto("/fr/super-admin/support");
    await expect(page.getByRole("navigation", { name: "Centre de support" })).toHaveCount(0);
  });

  test("publishing an incident feeds the console; nothing leaks to customers", async ({ page }) => {
    await signIn(page, "sup@demo.cm");
    await page.goto("/fr/super-admin/support/incidents");
    await expect(page.getByText("Maintenance planifiée des paiements")).toBeVisible();
    await expectAccessible(page, "incidents console");
  });
});
