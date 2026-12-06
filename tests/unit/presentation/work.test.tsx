import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApprovalInbox } from "@/presentation/work/approvals";
import { WorkCalendar } from "@/presentation/work/calendar";
import { GlobalSearch, WorkspaceSearchBox } from "@/presentation/work/search";
import { ORG_SAWA, renderInWorkspace, setup } from "../harness";

describe("approval inbox", () => {
  it("reviews a step: a rejection needs a reason, an approval moves it to the next step", async () => {
    const h = setup({ email: "fin@demo.cm" });
    renderInWorkspace(<ApprovalInbox />, h);
    const table = await screen.findByRole("table", { name: "Demandes en attente de votre décision" });
    const row = await within(table).findByRole("row", { name: /FAC-2026-014/ });
    expect(row).toHaveTextContent("12 500 000 XAF");
    expect(row).toHaveTextContent("1 sur 2 — Contrôle financier");
    expect(row).toHaveTextContent(/En retard/);
    const user = userEvent.setup();
    await user.click(within(row).getByRole("button", { name: "Examiner FAC-2026-014" }));
    const dialog = await screen.findByRole("dialog", { name: "Demande FAC-2026-014" });
    expect(within(dialog).getByRole("list", { name: "Historique" })).toHaveTextContent("Soumise · Inès Ngono");
    await user.click(within(dialog).getByRole("button", { name: "Refuser" }));
    expect(await within(dialog).findByText("Indiquez le motif (5 caractères minimum).")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Approuver" }));
    expect(await screen.findByRole("status")).toHaveTextContent("FAC-2026-014 approuvée : elle passe à l'étape suivante.");
    await waitFor(() => expect(within(table).queryByRole("row", { name: /FAC-2026-014/ })).not.toBeInTheDocument());
  });

  it("never offers to approve one's own request, and filters by kind and state", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderInWorkspace(<ApprovalInbox />, h);
    const table = await screen.findByRole("table", { name: "Demandes en attente de votre décision" });
    const own = await within(table).findByRole("row", { name: /BC-0042/ });
    const user = userEvent.setup();
    expect(within(own).getByRole("button", { name: "Détails BC-0042" })).toHaveTextContent("Détails");
    await user.click(within(own).getByRole("button", { name: "Détails BC-0042" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/une autre personne doit la valider/)).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Approuver" })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Fermer" }));
    await user.selectOptions(screen.getByLabelText("Type"), "LEAVE_REQUEST");
    await waitFor(() => expect(screen.getByRole("table").querySelectorAll("tbody tr")).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Traitées" }));
    expect(await screen.findByRole("table", { name: "Demandes déjà traitées" })).toHaveTextContent("Aucune demande traitée.");
    await user.selectOptions(screen.getByLabelText("Type"), "");
    expect(await screen.findByRole("row", { name: /RJ-2026-11-28/ })).toHaveTextContent("Approuvée");
  });
});

describe("global search", () => {
  it("shows only readable results, highlighted as text, with links to web pages", async () => {
    const h = setup({ email: "tec@demo.cm", search: "q=dalle" });
    renderInWorkspace(<GlobalSearch />, h);
    const results = await screen.findByRole("region", { name: "Résultats de recherche" });
    const items = await within(results).findAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(results).getByRole("link", { name: "Coulage dalle R+2" })).toHaveAttribute("href", expect.stringContaining(`/workspace/${ORG_SAWA}/operations/tasks?project=`));
    expect(results.querySelectorAll("mark")[0]).toHaveTextContent("dalle");
    expect(results).not.toHaveTextContent(/FAC-2026-014/);
    expect(results).not.toHaveTextContent(/\d+ résultats?/);
  });

  it("refuses too short queries and puts the query in the address", async () => {
    const h = setup({ email: "cp@demo.cm", pathname: `/workspace/${ORG_SAWA}/search` });
    renderInWorkspace(<GlobalSearch />, h);
    expect(screen.getByText(/Saisissez au moins deux caractères/)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Termes recherchés"), "a");
    await user.click(screen.getByRole("button", { name: "Rechercher partout" }));
    expect(await screen.findByText("Saisissez au moins 2 caractères.")).toBeInTheDocument();
    expect(h.calls).toHaveLength(0);
    await user.type(screen.getByLabelText("Termes recherchés"), "cier");
    await user.selectOptions(screen.getByLabelText("Type"), "SUPPLIER");
    await user.click(screen.getByRole("button", { name: "Rechercher partout" }));
    expect(h.router.replace).toHaveBeenCalledWith(`/workspace/${ORG_SAWA}/search?q=acier&type=SUPPLIER`);
  });

  it("the top bar box opens the search page", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderInWorkspace(<WorkspaceSearchBox />, h);
    const user = userEvent.setup();
    await user.type(screen.getByRole("searchbox", { name: "Termes recherchés" }), " ferraillage ");
    await user.click(screen.getByRole("button", { name: "Rechercher partout" }));
    expect(h.router.push).toHaveBeenCalledWith(`/workspace/${ORG_SAWA}/search?q=ferraillage`);
  });
});

describe("calendar", () => {
  it("shows the month grid, the agenda, and exports what is shown", async () => {
    const h = setup({ email: "cp@demo.cm" });
    const create = vi.fn(() => "blob:ics");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    renderInWorkspace(<WorkCalendar />, h);
    const grid = await screen.findByRole("table");
    expect(await within(grid).findByText("Réunion de chantier hebdomadaire")).toBeInTheDocument();
    expect(grid.querySelectorAll("thead th")).toHaveLength(7);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Agenda" }));
    const list = await screen.findByRole("list", { name: "Agenda" });
    expect(list).toHaveTextContent("Réunion de chantier hebdomadaire");
    await user.click(screen.getByRole("button", { name: "Exporter (.ics)" }));
    expect(create).toHaveBeenCalledTimes(1);
    await user.selectOptions(screen.getByLabelText("Type"), "LEAVE");
    await user.click(screen.getByRole("button", { name: "Mois suivant" }));
    await waitFor(() => expect(h.calls.at(-1)?.search).toContain("kind=LEAVE"));
  });

  it("a role only sees its own events", async () => {
    const h = setup({ email: "fin@demo.cm" });
    renderInWorkspace(<WorkCalendar />, h);
    await screen.findByText("Réunion de chantier hebdomadaire");
    expect(screen.queryByText("Réception des armatures")).not.toBeInTheDocument();
  });
});
