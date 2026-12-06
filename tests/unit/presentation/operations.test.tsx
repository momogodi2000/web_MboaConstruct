import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { OperationsCircuits } from "@/presentation/operations/circuits";
import { OperationsFinance } from "@/presentation/operations/finance";
import { OperationsQuality } from "@/presentation/operations/quality";
import { OperationsSite } from "@/presentation/operations/site";
import { OperationsTasks } from "@/presentation/operations/tasks";
import { WorkspaceShell } from "@/presentation/shells/workspace-shell";
import { renderInWorkspace, setup } from "../harness";

const PB = "aaaaaaaa-0000-4000-8000-000000000002";
type Rows = Record<string, Record<string, unknown>[]>;
const rowsOf = (h: { world: unknown }) => (h.world as { rows: Rows }).rows;

describe("operations: navigation", () => {
  it("the technician sees the operations section for its features only", () => {
    renderInWorkspace(
      <WorkspaceShell>
        <p>x</p>
      </WorkspaceShell>,
      setup({ email: "tec@demo.cm" }),
    );
    for (const name of ["Tâches", "Journal de chantier", "Qualité"]) expect(screen.getByRole("link", { name })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Suivi financier" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Circuits de validation" })).not.toBeInTheDocument();
  });
});

describe("operations: tasks", () => {
  it("a 500-task schedule shows 100 rows per page at most (API maximum)", async () => {
    renderInWorkspace(<OperationsTasks />, setup({ email: "cp@demo.cm", search: `project=${PB}` }));
    expect(await screen.findByRole("navigation", { name: "Page" })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Lignes par page"), "100");
    await waitFor(() => expect(within(screen.getByRole("table", { name: "Tâches" })).getAllByRole("row")).toHaveLength(101));
  });

  it("technician moves a task forward; filters and search narrow the list", async () => {
    const h = setup({ email: "tec@demo.cm" });
    renderInWorkspace(<OperationsTasks />, h);
    const table = await screen.findByRole("table", { name: "Tâches" });
    expect(await within(table).findByText("Coulage dalle R+2")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Nouvelle tâche" })).not.toBeInTheDocument();
    await userEvent.click(within(table).getByRole("button", { name: "Terminée : Coulage dalle R+2" }));
    expect(await screen.findByText("« Coulage dalle R+2 » passe à « Terminée ».")).toBeInTheDocument();
    expect(rowsOf(h).tasks!.find((t) => t.id === "tk-1")!.status).toBe("done");
    await userEvent.selectOptions(screen.getByLabelText("Filtrer par statut"), "review");
    await waitFor(() => expect(within(screen.getByRole("table", { name: "Tâches" })).queryByText("Ferraillage poteaux R+3")).not.toBeInTheDocument());
    expect(screen.getByText("Contrôle armatures R+2")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Filtrer par statut"), "");
    await userEvent.type(screen.getByLabelText("Rechercher une tâche"), "étanchéité");
    await userEvent.click(screen.getByRole("button", { name: "Rechercher" }));
    await waitFor(() => expect(within(screen.getByRole("table", { name: "Tâches" })).getAllByRole("row")).toHaveLength(2));
  });

  it("project manager creates an assigned task; large projects page their schedule", async () => {
    const h = setup({ email: "cp@demo.cm", search: `project=${PB}` });
    renderInWorkspace(<OperationsTasks />, h);
    expect(await screen.findByRole("navigation", { name: "Page" })).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Tâches" })).getAllByRole("row")).toHaveLength(26);
    await userEvent.selectOptions(screen.getByLabelText("Projet"), "aaaaaaaa-0000-4000-8000-000000000001");
    await userEvent.click(await screen.findByRole("button", { name: "Créer la tâche" }));
    expect(await screen.findByText("Champ obligatoire.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Tâche/), "Pose menuiseries");
    await userEvent.type(screen.getByLabelText("Début prévu"), "2027-01-10");
    await userEvent.type(screen.getByLabelText("Fin prévue"), "2027-01-05");
    await userEvent.click(screen.getByRole("button", { name: "Créer la tâche" }));
    expect(await screen.findByText("La fin de période doit suivre le début.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Fin prévue"));
    await userEvent.type(screen.getByLabelText("Fin prévue"), "2027-01-20");
    await userEvent.selectOptions(await screen.findByLabelText("Responsable"), "u-tec");
    await userEvent.click(screen.getByRole("button", { name: "Créer la tâche" }));
    expect(await screen.findByText("Tâche « Pose menuiseries » créée.")).toBeInTheDocument();
    expect(rowsOf(h).tasks!.find((t) => t.name === "Pose menuiseries")).toMatchObject({ assigned_to: "u-tec", planned_end: "2027-01-20" });
  });
});

describe("operations: site diary and incidents", () => {
  it("technician creates and submits a report and declares an incident", async () => {
    const h = setup({ email: "tec@demo.cm" });
    renderInWorkspace(<OperationsSite />, h);
    const form = await screen.findByRole("form", { name: "Nouveau rapport journalier" });
    await userEvent.click(within(form).getByRole("button", { name: "Créer le rapport" }));
    expect(await within(form).findByText("Champ obligatoire.")).toBeInTheDocument();
    await userEvent.clear(within(form).getByLabelText("Date"));
    await userEvent.type(within(form).getByLabelText("Date"), "2026-11-02");
    await userEvent.selectOptions(within(form).getByLabelText("Météo"), "RAINY");
    await userEvent.type(within(form).getByLabelText("Travaux réalisés"), "Ferraillage R+3");
    await userEvent.click(within(form).getByRole("button", { name: "Créer le rapport" }));
    expect(await screen.findByText(/^Rapport du .* créé en brouillon\.$/)).toBeInTheDocument();
    const reports = screen.getByRole("table", { name: "Rapports journaliers" });
    const row = (await within(reports).findAllByText("Pluie")).map((c) => c.closest("tr")!).find((r) => within(r).queryByText("Brouillon"))!;
    await userEvent.click(within(row).getByRole("button", { name: /^Soumettre le rapport/ }));
    expect(await screen.findByText(/^Rapport RJ-[\d-]+ mis à jour\.$/)).toBeInTheDocument();
    expect(within(reports).queryByRole("button", { name: /^Approuver/ })).not.toBeInTheDocument();

    const inc = screen.getByRole("form", { name: "Déclarer un incident" });
    await userEvent.click(within(inc).getByRole("button", { name: "Déclarer l'incident" }));
    expect(await within(inc).findByText("Champ obligatoire.")).toBeInTheDocument();
    await userEvent.selectOptions(within(inc).getByLabelText("Type"), "accident");
    await userEvent.selectOptions(within(inc).getByLabelText("Gravité"), "HIGH");
    await userEvent.type(within(inc).getByLabelText("Description"), "Coupure à la main, ouvrier ferrailleur.");
    await userEvent.click(within(inc).getByRole("button", { name: "Déclarer l'incident" }));
    expect(await screen.findByText("Incident déclaré : les responsables HSE sont prévenus.")).toBeInTheDocument();
    expect(await within(screen.getByRole("table", { name: "Incidents HSE" })).findByText("Coupure à la main, ouvrier ferrailleur.")).toBeInTheDocument();
  });

  it("project manager approves one report and rejects another with a reason", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderInWorkspace(<OperationsSite />, h);
    const reports = await screen.findByRole("table", { name: "Rapports journaliers" });
    await userEvent.click(await within(reports).findByRole("button", { name: "Rejeter le rapport RJ-2026-119" }));
    const dialog = await screen.findByRole("dialog", { name: "Rejeter le rapport RJ-2026-119" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Rejeter" }));
    expect(await within(dialog).findByText("Champ obligatoire.")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Motif du rejet"), "Effectifs non renseignés");
    await userEvent.click(within(dialog).getByRole("button", { name: "Rejeter" }));
    expect(await screen.findByText("Rapport RJ-2026-119 mis à jour.")).toBeInTheDocument();
    expect(rowsOf(h)["daily-reports"]!.find((r) => r.id === "rj-2")).toMatchObject({ status: "REJECTED", rejection_reason: "Effectifs non renseignés" });
    await userEvent.click(await within(reports).findByRole("button", { name: "Soumettre le rapport RJ-2026-119" }));
    await userEvent.click(await within(reports).findByRole("button", { name: "Approuver le rapport RJ-2026-119" }));
    await waitFor(() => expect(rowsOf(h)["daily-reports"]!.find((r) => r.id === "rj-2")!.status).toBe("APPROVED"));
  });
});

describe("operations: quality", () => {
  it("engineer adds a corrective action, resolves a ready non-conformity and declares a new one", async () => {
    const h = setup({ email: "ing@demo.cm" });
    renderInWorkspace(<OperationsQuality />, h);
    const table = await screen.findByRole("table", { name: "Non-conformités" });
    expect(await within(table).findByText("Enrobage insuffisant poutre B4")).toBeInTheDocument();
    expect(within(table).queryByRole("button", { name: "Lever la non-conformité NC-2026-007" })).not.toBeInTheDocument();
    await userEvent.click(within(table).getByRole("button", { name: "Lever la non-conformité NC-2026-006" }));
    expect(await screen.findByText("Non-conformité NC-2026-006 levée.")).toBeInTheDocument();
    await userEvent.click(within(table).getByRole("button", { name: "Ajouter une action à NC-2026-007" }));
    const dialog = await screen.findByRole("dialog", { name: "Action corrective pour NC-2026-007" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Ajouter une action" }));
    expect(await within(dialog).findByText("Champ obligatoire.")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Action à mener"), "Contrôle d'enrobage au pachomètre");
    await userEvent.click(within(dialog).getByRole("button", { name: "Ajouter une action" }));
    expect(await screen.findByText("Action corrective ajoutée à NC-2026-007.")).toBeInTheDocument();
    expect(await within(table).findByText("Contrôle d'enrobage au pachomètre · à faire")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Déclarer" }));
    expect(await screen.findAllByText("Champ obligatoire.")).not.toHaveLength(0);
    await userEvent.type(screen.getByLabelText(/^Intitulé/), "Fissure voile V3");
    await userEvent.type(screen.getByLabelText("Description"), "Fissure de retrait au R+1");
    await userEvent.selectOptions(screen.getByLabelText("Gravité"), "MAJOR");
    await userEvent.click(screen.getByRole("button", { name: "Déclarer" }));
    expect(await screen.findByText(/^Non-conformité NC-2026-\d+ déclarée\.$/)).toBeInTheDocument();
  });

  it("a technician declares but does not follow up", async () => {
    renderInWorkspace(<OperationsQuality />, setup({ email: "tec@demo.cm" }));
    expect(await screen.findByText("Enrobage insuffisant poutre B4")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Lever/ })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Déclarer une non-conformité" })).toBeInTheDocument();
  });
});

describe("operations: finance follow-up", () => {
  it("finance officer sees budget KPIs, the 80 % alert, retention and a read-only expense journal", async () => {
    renderInWorkspace(<OperationsFinance />, setup({ email: "fin@demo.cm" }));
    expect(await screen.findByText("850 000 000 XAF")).toBeInTheDocument();
    expect(screen.getByText("82,6 % du budget consommé")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Seuil de 80 % du budget dépassé.");
    expect(screen.getByRole("progressbar", { name: "Consommation du budget" })).toHaveAttribute("aria-valuenow", "83");
    expect(screen.getByText("Déjà libéré : 0 XAF")).toBeInTheDocument();
    const journal = await screen.findByRole("table", { name: "Journal des dépenses" });
    expect(await within(journal).findByText("Location grue mobile (3 jours)")).toBeInTheDocument();
    // M6-12 is consultation-only on the web: approval is offered in the desktop app, never as a paywall.
    expect(within(journal).queryByRole("button", { name: /^Approuver/ })).not.toBeInTheDocument();
    expect(screen.getAllByText(/application de bureau/i).length).toBeGreaterThan(0);
    await userEvent.selectOptions(screen.getByLabelText("Filtrer par statut"), "approved");
    await waitFor(() => expect(within(screen.getByRole("table", { name: "Journal des dépenses" })).queryByText("Gardiennage décembre")).not.toBeInTheDocument());
  });
});

describe("operations: document circuits", () => {
  it("document controller starts a two-step circuit and decides its own step", async () => {
    const h = setup({ email: "doc@demo.cm" });
    renderInWorkspace(<OperationsCircuits />, h);
    expect(screen.getByText(/l'API ne permet pas encore de lister/)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Lancer le circuit" }));
    expect(await screen.findAllByText("Champ obligatoire.")).toHaveLength(2);
    await userEvent.selectOptions(await screen.findByLabelText("Document"), "doc-4");
    await userEvent.selectOptions(await screen.findByLabelText("Approbateur de l'étape 1"), "u-doc");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter une étape" }));
    await userEvent.selectOptions(screen.getByLabelText("Approbateur de l'étape 2"), "u-doc");
    await userEvent.click(screen.getByRole("button", { name: "Lancer le circuit" }));
    expect(await screen.findByText("Un approbateur ne peut figurer qu'une fois dans le circuit.")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Approbateur de l'étape 2"), "u-cp");
    await userEvent.click(screen.getByRole("button", { name: "Lancer le circuit" }));
    const steps = await screen.findByRole("table", { name: "Étapes du circuit « Approval for Note de calcul fondations »" });
    expect(within(steps).getByText("cp@demo.cm")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Rejeter l'étape" }));
    expect(await screen.findByText("Champ obligatoire.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Vos commentaires"), "Conforme au CCTP");
    await userEvent.click(screen.getByRole("button", { name: "Approuver l'étape" }));
    expect(await screen.findByText("Étape 1 approuvée.")).toBeInTheDocument();
    expect(within(steps).getByText("Conforme au CCTP")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approuver l'étape" })).not.toBeInTheDocument();
  });

  it("a decision taken elsewhere meanwhile is a conflict, never overwritten", async () => {
    const h = setup({ email: "doc@demo.cm" });
    renderInWorkspace(<OperationsCircuits />, h);
    await screen.findByRole("option", { name: /Note de calcul fondations/ });
    await screen.findByRole("option", { name: /Dorothée Ekambi/ });
    await userEvent.selectOptions(screen.getByLabelText("Document"), "doc-4");
    await userEvent.selectOptions(await screen.findByLabelText("Approbateur de l'étape 1"), "u-doc");
    await userEvent.click(screen.getByRole("button", { name: "Lancer le circuit" }));
    await screen.findByRole("button", { name: "Approuver l'étape" });
    (rowsOf(h).workflows![0]!.steps as { version: number }[])[0]!.version = 2;
    await userEvent.click(screen.getByRole("button", { name: "Approuver l'étape" }));
    expect(await screen.findByText("Modification concurrente")).toBeInTheDocument();
    expect((rowsOf(h).workflows![0]!.steps as { status: string }[])[0]!.status).toBe("PENDING");
  });
});
