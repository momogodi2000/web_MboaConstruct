import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DomainError } from "@/domain/shared/errors";
import { AsyncContent } from "@/presentation/access/async-content";
import { DenialNotice } from "@/presentation/access/denial-notice";
import { ConflictNotice, ErrorView } from "@/presentation/access/error-view";
import { NotificationBell } from "@/presentation/shells/notification-bell";
import { WorkspaceShell } from "@/presentation/shells/workspace-shell";
import { RoleDashboard } from "@/presentation/workspace/dashboard";
import { DesktopRequired } from "@/presentation/workspace/desktop-required";
import { FeatureGate, IfCan } from "@/presentation/workspace/feature-gate";
import { ModuleOverview } from "@/presentation/workspace/module-overview";
import { NotificationsList } from "@/presentation/workspace/notifications-list";
import { ProjectOverview } from "@/presentation/workspace/project-overview";
import { useOptionalWorkspace, useWorkspace } from "@/presentation/workspace/workspace-context";
import { ORG_SAWA, renderInWorkspace, renderUI, setup } from "../harness";

const ORG_WOURI = "22222222-2222-4222-8222-222222222222";
const ORG_RO = "33333333-3333-4333-8333-333333333333";

describe("workspace shell and dashboards", () => {
  it("builds navigation, switches organization and project", async () => {
    const h = setup({ pathname: `/workspace/${ORG_SAWA}/projects` });
    renderInWorkspace(<WorkspaceShell><p>content</p></WorkspaceShell>, h);
    const nav = screen.getByRole("navigation", { name: "Navigation de l'espace de travail" });
    expect(within(nav).getByRole("link", { name: "Gestion de projet" })).toHaveAttribute("aria-current", "page");
    await userEvent.selectOptions(screen.getByLabelText("Projet"), "aaaaaaaa-0000-4000-8000-000000000001");
    expect(h.router.push).toHaveBeenCalledWith(`/workspace/${ORG_SAWA}/projects/aaaaaaaa-0000-4000-8000-000000000001`);
    await userEvent.selectOptions(screen.getByLabelText("Organisation"), ORG_WOURI);
    await waitFor(() => expect(h.router.push).toHaveBeenCalledWith(`/workspace/${ORG_WOURI}`));
    expect(screen.getByText("Chef de projet")).toBeInTheDocument();
  });

  it("organization switch failure is announced", async () => {
    const h = setup();
    h.world.people.find((p) => p.email === "cp@demo.cm")!.memberships.push({ org: "gone", role: "CP", seat: "FULL" });
    renderInWorkspace(<WorkspaceShell><p>x</p></WorkspaceShell>, h);
    h.world.people.find((p) => p.email === "cp@demo.cm")!.memberships.pop();
    await userEvent.selectOptions(screen.getByLabelText("Organisation"), "gone");
    expect(await screen.findByText("Changement d'organisation refusé.")).toBeInTheDocument();
  });

  it("read-only banner and single-organization label", () => {
    const h = setup({ email: "ro@demo.cm" });
    renderInWorkspace(<WorkspaceShell><p>x</p></WorkspaceShell>, h, ORG_RO);
    expect(screen.getByRole("status")).toHaveTextContent("Abonnement en lecture seule");
    expect(screen.getByText("Bâtisseurs du Nord", { selector: "span" })).toBeInTheDocument();
  });

  it("role dashboards: project manager, client guest", () => {
    const h = setup();
    const { unmount } = renderInWorkspace(<RoleDashboard slots={{ project_manager: <p>slot</p> }} />, h);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Tableau de bord du chef de projet");
    expect(screen.getByText("slot")).toBeInTheDocument();
    expect(screen.getByText("Projets accessibles")).toBeInTheDocument();
    unmount();
    const g = setup({ email: "cli@demo.cm" });
    renderInWorkspace(<RoleDashboard />, g);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Portail client");
    expect(screen.queryByText("Projets accessibles")).not.toBeInTheDocument();
  });

  it("module overview lists features with web availability", async () => {
    const h = setup();
    renderInWorkspace(<ModuleOverview code="M2" />, h);
    const table = screen.getByRole("table", { name: /Estimation des coûts/ });
    await waitFor(() => expect(within(table).getAllByText(/Bordereau|estimation|Estimation|métré/i).length).toBeGreaterThan(0));
    expect(within(table).getAllByRole("link", { name: "Application de bureau" })[0]).toHaveAttribute("href", expect.stringContaining("/desktop-required?feature="));
    expect(within(table).getAllByText("Consultation").length).toBeGreaterThan(0);
  });

  it("a module hidden for the role shows a denial", () => {
    const h = setup({ email: "cli@demo.cm" });
    renderInWorkspace(<ModuleOverview code="M12" />, h);
    expect(screen.getByRole("heading", { name: "Accès non autorisé" })).toBeInTheDocument();
  });

  it("desktop-required page explains with the feature name", async () => {
    const h = setup({ search: "feature=M10-03" });
    renderInWorkspace(<DesktopRequired />, h);
    expect(screen.getByRole("heading", { name: "Disponible dans l'application de bureau" })).toBeInTheDocument();
    expect(screen.queryByText("Voir les offres")).not.toBeInTheDocument();
  });

  it("project overview and unknown project", () => {
    const h = setup();
    const { unmount } = renderInWorkspace(<ProjectOverview projectId="aaaaaaaa-0000-4000-8000-000000000001" />, h);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Immeuble R+4 Bonapriso");
    unmount();
    renderInWorkspace(<ProjectOverview projectId="nope" />, h);
    expect(screen.getByText("Projet introuvable ou non accessible.")).toBeInTheDocument();
  });

  it("feature gate shows content or the most relevant denial; IfCan hides writes", () => {
    const h = setup();
    function Probe() {
      const w = useWorkspace();
      return <p>{w.can("M3-01") ? "can" : "cannot"}</p>;
    }
    renderInWorkspace(
      <>
        <FeatureGate features={["M3-01"]}><p>open</p></FeatureGate>
        <FeatureGate features={["M9-03", "M2-03"]}><p>never</p></FeatureGate>
        <IfCan feature="M3-01"><p>write-ok</p></IfCan>
        <IfCan feature="M2-03" fallback={<p>fallback</p>}><p>never</p></IfCan>
        <Probe />
      </>,
      h,
    );
    expect(screen.getByText("open")).toBeInTheDocument();
    expect(screen.queryByText("never")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Disponible dans l'application de bureau" })).toBeInTheDocument();
    expect(screen.getByText("write-ok")).toBeInTheDocument();
    expect(screen.getByText("fallback")).toBeInTheDocument();
    expect(screen.getByText("can")).toBeInTheDocument();
  });

  it("useWorkspace outside a provider throws; optional returns null", () => {
    function Bad() {
      useWorkspace();
      return null;
    }
    function Opt() {
      return <p>{useOptionalWorkspace() === null ? "none" : "some"}</p>;
    }
    expect(() => render(<Bad />)).toThrow(/WorkspaceProvider/);
    render(<Opt />);
    expect(screen.getByText("none")).toBeInTheDocument();
  });
});

describe("notifications", () => {
  it("lists, filters and marks as read; unsafe links are plain text", async () => {
    const h = setup();
    renderUI(<NotificationsList />);
    expect(await screen.findByText("Plan de ferraillage partagé")).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(within(items[1]!).queryByRole("link")).not.toBeInTheDocument();
    expect(within(items[0]!).getByRole("link", { name: "Ouvrir" })).toHaveAttribute("href", expect.stringContaining("/fr/workspace/"));
    await userEvent.click(within(items[0]!).getByRole("button", { name: "Marquer comme lue" }));
    await waitFor(() => expect(h.calls.some((c) => c.path === "/api/v1/notifications/n-1/read/")).toBe(true));
    await userEvent.click(screen.getByLabelText("Non lues uniquement"));
    await userEvent.click(screen.getByRole("button", { name: "Tout marquer comme lu" }));
    expect(await screen.findByText("Aucune notification.")).toBeInTheDocument();
  });

  it("bell shows the unread count", async () => {
    setup();
    renderUI(<NotificationBell href="/n" />);
    expect(await screen.findByRole("link", { name: "Notifications : 2 non lues" })).toBeInTheDocument();
  });
});

describe("access screens", () => {
  it.each(["permission", "plan", "quota", "desktop_exclusive", "suspended", "unavailable"] as const)("denial %s renders its own screen", (reason) => {
    renderUI(<DenialNotice reason={reason} featureId="M2-01" orgId="o" canManageBilling />);
    expect(document.querySelector(`[data-denial="${reason}"]`)).not.toBeNull();
    if (reason === "plan") expect(screen.getByRole("link", { name: "Voir les offres" })).toHaveAttribute("href", "/admin/o/billing");
    if (reason === "suspended") expect(screen.getByRole("link", { name: "Régulariser l'abonnement" })).toBeInTheDocument();
    if (reason !== "plan") expect(screen.queryByText("Voir les offres")).not.toBeInTheDocument();
  });

  it("guests never see an upgrade and members are told to ask the owner", () => {
    const { unmount } = renderUI(<DenialNotice reason="plan" isExternalGuest canManageBilling orgId="o" />);
    expect(screen.getByText("Cette fonctionnalité n'est pas disponible pour votre accès invité.")).toBeInTheDocument();
    expect(screen.queryByText("Voir les offres")).not.toBeInTheDocument();
    unmount();
    renderUI(<DenialNotice reason="plan" />);
    expect(screen.getByText(/Contactez l'administrateur/)).toBeInTheDocument();
  });

  it("error view maps kinds; conflict notice offers a reload", async () => {
    const err = (kind: DomainError["kind"], extra: Partial<ConstructorParameters<typeof DomainError>[0]> = {}) => new DomainError({ kind, status: 400, code: "X", message: "server says", ...extra });
    let retried = 0;
    const { unmount } = renderUI(<ErrorView error={err("network")} onRetry={() => (retried += 1)} />);
    expect(screen.getByText("Serveur injoignable")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(retried).toBe(1);
    unmount();
    const r2 = renderUI(<ErrorView error={err("server")} />);
    expect(screen.getByText("server says")).toBeInTheDocument();
    r2.unmount();
    const r3 = renderUI(<ErrorView error={err("denied", { denial: "desktop_exclusive" })} />);
    expect(screen.getByRole("heading", { name: "Disponible dans l'application de bureau" })).toBeInTheDocument();
    r3.unmount();
    let reloaded = false;
    renderUI(<ConflictNotice error={err("conflict", { currentVersion: 4 })} onReload={() => (reloaded = true)} />);
    expect(screen.getByText("Version actuelle sur le serveur : 4")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Recharger la dernière version" }));
    expect(reloaded).toBe(true);
  });

  it("async content: loading, error, empty and data", () => {
    const base = { refetch: () => undefined };
    const a = renderUI(<AsyncContent query={{ ...base, data: undefined, error: null, isPending: true }}>{() => <p>data</p>}</AsyncContent>);
    expect(screen.getByText("Chargement…")).toBeInTheDocument();
    a.unmount();
    const b = renderUI(<AsyncContent query={{ ...base, data: "payload", error: null, isPending: false }}>{(d) => <p>{d}</p>}</AsyncContent>);
    expect(screen.getByText("payload")).toBeInTheDocument();
    b.unmount();
    const c = renderUI(<AsyncContent query={{ ...base, data: undefined, error: null, isPending: false }}>{() => <p>never</p>}</AsyncContent>);
    expect(screen.queryByText("never")).not.toBeInTheDocument();
    c.unmount();
    renderUI(<AsyncContent query={{ ...base, data: undefined, error: new DomainError({ kind: "not_found", status: 404, code: "NOT_FOUND", message: "x" }), isPending: false }}>{() => <p>never</p>}</AsyncContent>);
    expect(screen.getByText("Introuvable")).toBeInTheDocument();
  });
});
