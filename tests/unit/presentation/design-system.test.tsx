import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Alert, Badge, Button, Card, DefinitionList, EmptyState, KpiCard, PageHeader, ProgressBar, Skeleton } from "@/presentation/design-system/components";
import { ConfirmDialog, Dialog } from "@/presentation/design-system/dialog";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { DataTable, Pagination } from "@/presentation/design-system/table";
import { Tabs } from "@/presentation/design-system/tabs";
import { formatDate, formatDateTime, humanize, money, statusTone } from "@/presentation/format";
import { LanguageSwitcher } from "@/presentation/shells/language-switcher";
import { renderUI, setup } from "../harness";

describe("design system", () => {
  it("buttons, cards, badges, alerts and headers", () => {
    render(
      <>
        <Button variant="danger" size="small" busy>
          Go
        </Button>
        <Card title="Titre" actions={<span>act</span>} headingLevel={3}>
          body
        </Card>
        <Badge tone="success">OK</Badge>
        <Alert tone="success" title="Done" role="status">
          fine
        </Alert>
        <Alert tone="warning">warn</Alert>
        <Alert>info</Alert>
        <PageHeader title="Page" description="desc" actions={<span>a</span>} />
        <Skeleton label="Loading" lines={2} />
        <EmptyState title="Empty">nothing</EmptyState>
        <ProgressBar value={140} label="Usage" tone="danger" />
        <KpiCard label="KPI" value={3} hint="hint" />
        <DefinitionList items={[["k", "v"]]} />
      </>,
    );
    expect(screen.getByRole("button", { name: "Go" })).toBeDisabled();
    expect(screen.getByRole("heading", { level: 3, name: "Titre" })).toBeInTheDocument();
    expect(screen.getByText("fine").closest(".ce-alert")).toHaveAttribute("role", "status");
    expect(screen.getByRole("progressbar", { name: "Usage" })).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByText("v").tagName).toBe("DD");
  });

  it("form fields wire labels, hints and errors", () => {
    render(
      <>
        <TextField label="Nom" hint="Votre nom" error="Requis" />
        <SelectField label="Choix" options={[{ value: "a", label: "A" }]} error="Mauvais" />
        <TextAreaField label="Texte" hint="h" />
        <CheckboxField label="Accepter" error="Obligatoire" />
      </>,
    );
    const input = screen.getByLabelText("Nom");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input.getAttribute("aria-describedby")).toMatch(/hint.*error/);
    expect(screen.getAllByRole("alert")).toHaveLength(3);
    expect(screen.getByLabelText("Accepter")).toHaveAttribute("type", "checkbox");
  });

  it("table with row headers, empty state and pagination", async () => {
    const onPage = vi.fn();
    render(
      <>
        <DataTable caption="Liste" rows={[{ id: "1", n: "Un", v: 2 }]} rowKey={(r) => r.id} columns={[{ key: "n", header: "Nom", cell: (r) => r.n }, { key: "v", header: "Valeur", numeric: true, cell: (r) => r.v }]} />
        <DataTable caption="Vide" rows={[]} rowKey={() => "x"} empty="Rien" columns={[{ key: "n", header: "Nom", cell: () => "" }]} />
        <Pagination page={2} hasNext hasPrevious onPage={onPage} labels={{ previous: "Préc", next: "Suiv", page: "Page" }} />
        <Pagination page={1} hasNext={false} hasPrevious={false} onPage={onPage} labels={{ previous: "P", next: "N", page: "X" }} />
      </>,
    );
    expect(screen.getByRole("rowheader", { name: "Un" })).toBeInTheDocument();
    expect(screen.getByText("Rien")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Suiv" }));
    await userEvent.click(screen.getByRole("button", { name: "Préc" }));
    expect(onPage.mock.calls).toEqual([[3], [1]]);
  });

  it("a table that may scroll sideways is a labelled region reachable with the keyboard", () => {
    render(
      <>
        <DataTable caption="Par offre" scrollLabel="Par offre" rows={[]} rowKey={() => "x"} columns={[{ key: "n", header: "Nom", cell: () => "" }]} />
        <DataTable caption="Simple" rows={[]} rowKey={() => "x"} columns={[{ key: "n", header: "Nom", cell: () => "" }]} />
      </>,
    );
    const region = screen.getByRole("region", { name: "Par offre" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(region).toContainElement(screen.getByRole("table", { name: "Par offre" }));
    expect(screen.queryByRole("region", { name: "Simple" })).toBeNull();
  });

  it("tabs follow the ARIA pattern with arrow keys", async () => {
    render(<Tabs label="Onglets" tabs={[{ id: "a", label: "A", content: "Contenu A" }, { id: "b", label: "B", content: "Contenu B" }, { id: "c", label: "C", content: "Contenu C" }]} />);
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Contenu A");
    await userEvent.click(screen.getByRole("tab", { name: "B" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Contenu B");
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "C" })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "A" })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "C" })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "A" })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "C" })).toHaveAttribute("aria-selected", "true");
  });

  it("dialogs open, confirm and cancel", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const { rerender } = render(<ConfirmDialog open title="Sûr ?" message="Action" confirmLabel="Oui" cancelLabel="Non" onConfirm={onConfirm} onCancel={onCancel} danger />);
    await userEvent.click(screen.getByRole("button", { name: "Oui", hidden: true }));
    await userEvent.click(screen.getByRole("button", { name: "Non", hidden: true }));
    expect(onConfirm).toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalled();
    rerender(<ConfirmDialog open={false} title="Sûr ?" message="Action" confirmLabel="Oui" cancelLabel="Non" onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.queryByText("Action")).not.toBeInTheDocument();
    render(<Dialog open title="Simple" onClose={() => undefined}>corps</Dialog>);
    expect(screen.getByText("corps")).toBeInTheDocument();
  });

  it("language switcher keeps the path and query", async () => {
    const h = setup({ pathname: "/pricing", search: "a=1" });
    renderUI(<LanguageSwitcher tone="dark" />);
    await userEvent.click(screen.getByRole("button", { name: /English/ }));
    expect(h.router.replace).toHaveBeenCalledWith("/pricing?a=1", { locale: "en" });
  });
});

describe("format helpers", () => {
  it("dates, money, enums and tones", () => {
    expect(formatDate(null, "fr")).toBe("—");
    expect(formatDate("not a date", "fr")).toBe("not a date");
    expect(formatDate("2026-12-06T10:00:00Z", "en")).toMatch(/6 Dec 2026/);
    expect(formatDateTime("2026-12-06T10:00:00Z", "fr")).toMatch(/6 déc\. 2026/);
    expect(formatDateTime("x", "fr")).toBe("x");
    expect(formatDateTime(undefined, "fr")).toBe("—");
    expect(money(null, "fr")).toBe("—");
    expect(money({ amount: "10", currency: "XAF" }, "fr")).toBe("10 XAF");
    expect(humanize("ON_HOLD")).toBe("On hold");
    expect(humanize(null)).toBe("—");
    expect(statusTone("PAID")).toBe("success");
    expect(statusTone("overdue")).toBe("danger");
    expect(statusTone("pending")).toBe("warning");
    expect(statusTone(null)).toBe("neutral");
  });
});
