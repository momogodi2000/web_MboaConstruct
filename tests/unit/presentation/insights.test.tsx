import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InsightsAi } from "@/presentation/insights/ai";
import { InsightsBim } from "@/presentation/insights/bim";
import { InsightsCompliance } from "@/presentation/insights/compliance";
import { InsightsExecutive } from "@/presentation/insights/executive";
import { InsightsHr } from "@/presentation/insights/hr";
import { WorkspaceShell } from "@/presentation/shells/workspace-shell";
import { renderInWorkspace, setup } from "../harness";

/** A stand-in for three.js: jsdom has no WebGL. It records meshes, renders and disposal. */
const gl = vi.hoisted(() => ({ meshes: [] as { visible: boolean; userData: { storey?: string } }[], renders: 0, disposed: 0, fail: false }));
vi.mock("three", () => {
  class V {
    x = 0;
    y = 0;
    z = 0;
    set(x: number, y: number, z: number) {
      Object.assign(this, { x, y, z });
      return this;
    }
  }
  class WebGLRenderer {
    domElement = document.createElement("canvas");
    constructor() {
      if (gl.fail) throw new Error("no WebGL");
    }
    setPixelRatio() {}
    setSize() {}
    render() {
      gl.renders += 1;
    }
    dispose() {
      gl.disposed += 1;
    }
  }
  class Scene {
    background: unknown = null;
    add() {}
  }
  class Disposable {
    dispose() {}
  }
  class Mesh {
    position = new V();
    userData: { storey?: string } = {};
    visible = true;
    constructor(
      public geometry: Disposable,
      public material: Disposable,
    ) {
      gl.meshes.push(this);
    }
  }
  return {
    WebGLRenderer,
    Scene,
    Mesh,
    Color: class {},
    PerspectiveCamera: class {
      position = new V();
      up = new V();
    },
    AmbientLight: class {},
    DirectionalLight: class {
      position = new V();
    },
    BoxGeometry: Disposable,
    MeshLambertMaterial: Disposable,
  };
});
vi.mock("three/addons/controls/OrbitControls.js", () => ({
  OrbitControls: class {
    target = { set() {} };
    private fn: (() => void) | null = null;
    addEventListener(_: string, fn: () => void) {
      this.fn = fn;
    }
    listenToKeyEvents() {}
    update() {
      this.fn?.();
    }
    dispose() {}
  },
}));

const PB = "aaaaaaaa-0000-4000-8000-000000000002";

beforeEach(() => {
  gl.meshes = [];
  gl.renders = 0;
  gl.disposed = 0;
  gl.fail = false;
});

describe("insights: navigation", () => {
  it("each role sees the analytics pages of its features only", () => {
    renderInWorkspace(
      <WorkspaceShell>
        <p>x</p>
      </WorkspaceShell>,
      setup({ email: "tec@demo.cm" }),
    );
    for (const name of ["Tableaux de bord", "Maquette BIM", "Personnel"]) expect(screen.getByRole("link", { name })).toBeInTheDocument();
    for (const name of ["Analyses IA", "Conformité"]) expect(screen.queryByRole("link", { name })).not.toBeInTheDocument();
  });
});

describe("insights: executive", () => {
  it("project manager: portfolio, dashboard, S-curve with its data table; risk matrix needs Business", async () => {
    renderInWorkspace(<InsightsExecutive />, setup({ email: "cp@demo.cm" }));
    const portfolio = await screen.findByRole("table", { name: "Projets du portefeuille" });
    expect(within(portfolio).getByText("BNP-01 · Immeuble R+4 Bonapriso")).toBeInTheDocument();
    expect(await screen.findByText("9 jours perdus")).toBeInTheDocument();
    expect(screen.getByText("Score 64 / 100")).toBeInTheDocument();
    expect(screen.getByText("À risque")).toBeInTheDocument();
    const curve = await screen.findByRole("table", { name: "Données de la courbe en S" });
    expect(within(curve).getAllByRole("row")).toHaveLength(6);
    expect(screen.getByRole("img", { name: /Courbe en S/ })).toBeInTheDocument();
    expect(screen.getByText(/SPI 0,82 · CPI 0,76/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Non inclus dans votre abonnement" })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Projet"), PB);
    expect(await screen.findByText("Pas encore assez de données pour tracer la courbe.")).toBeInTheDocument();
  });

  it("technician: no portfolio, project dashboard only, S-curve refused by role", async () => {
    renderInWorkspace(<InsightsExecutive />, setup({ email: "tec@demo.cm" }));
    expect(await screen.findByText("Tâches terminées")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Portefeuille" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("heading", { name: "Accès non autorisé" }).length).toBeGreaterThan(0);
  });
});

describe("insights: AI", () => {
  it("anomalies are listed with a desktop explanation for handling them; delay prediction is a plan denial", async () => {
    renderInWorkspace(<InsightsAi />, setup({ email: "cp@demo.cm" }));
    const table = await screen.findByRole("table", { name: "Anomalies budgétaires" });
    expect(await within(table).findByText(/Béton prêt à l'emploi/)).toBeInTheDocument();
    expect(within(table).getByText("Traitée")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Disponible dans l'application de bureau" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Non inclus dans votre abonnement" })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Projet"), PB);
    expect(await screen.findByText("Aucune anomalie détectée.")).toBeInTheDocument();
  });
});

describe("insights: BIM", () => {
  it("3D view with storey isolation, the storey table follows; unprocessed models wait", async () => {
    const { unmount } = renderInWorkspace(<InsightsBim />, setup({ email: "ing@demo.cm" }));
    const storeys = await screen.findByRole("table", { name: "Éléments par niveau" });
    expect(within(storeys).getAllByRole("row")).toHaveLength(4);
    await waitFor(() => expect(document.querySelector('[data-viewer-state="ready"]')).not.toBeNull());
    expect(gl.meshes).toHaveLength(22);
    expect(screen.getByRole("img", { name: /BNP-01_ARC_R4\.ifc : 23 éléments, Tous les niveaux/ })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Isoler un niveau"), "R+1");
    expect(gl.meshes.filter((m) => m.visible)).toHaveLength(7);
    expect(within(screen.getByRole("table", { name: "Éléments par niveau" })).getAllByRole("row")).toHaveLength(2);
    const before = gl.renders;
    await userEvent.click(screen.getByRole("button", { name: "Recentrer la vue" }));
    expect(gl.renders).toBeGreaterThan(before);
    expect(await within(screen.getByRole("table", { name: "Éléments de la maquette" })).findByText("Poteau R+2 ON")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Maquette"), "bf-3");
    expect(await screen.findByText("La maquette sera consultable une fois traitée.")).toBeInTheDocument();
    expect(gl.disposed).toBe(1);
    unmount();
  });

  it("without WebGL the viewer says so and the tables remain", async () => {
    gl.fail = true;
    renderInWorkspace(<InsightsBim />, setup({ email: "ing@demo.cm" }));
    expect(await screen.findByText(/La vue 3D n'est pas disponible sur ce navigateur/)).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Éléments par niveau" })).toBeInTheDocument();
  });
});

describe("insights: workforce", () => {
  it("project manager: expiry badges, validity filter, grant and refuse leave", async () => {
    const h = setup({ email: "cp@demo.cm" });
    renderInWorkspace(<InsightsHr />, h);
    const certs = await screen.findByRole("table", { name: "Qualifications et habilitations" });
    expect(await within(certs).findByText("Jean Mballa")).toBeInTheDocument();
    expect(within(certs).getByText("Expire sous 30 jours")).toBeInTheDocument();
    expect(within(certs).getAllByText("Expirée")).toHaveLength(1);
    expect(within(certs).getByText("Valide")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Validité"), "invalid");
    await waitFor(() => expect(within(screen.getByRole("table", { name: "Qualifications et habilitations" })).getAllByRole("row")).toHaveLength(2));
    const leave = screen.getByRole("table", { name: "Demandes de congé" });
    await userEvent.click(await within(leave).findByRole("button", { name: "Accorder le congé de Jean Mballa" }));
    expect(await screen.findByText("Congé de Jean Mballa accordé.")).toBeInTheDocument();
    await userEvent.click(within(leave).getByRole("button", { name: "Refuser le congé de Samuel Nkodo" }));
    const dialog = screen.getByRole("dialog", { name: "Refuser le congé de Samuel Nkodo" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Refuser" }));
    expect(await within(dialog).findByText("Champ obligatoire.")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Motif du refus"), "Pic d'activité");
    await userEvent.click(within(dialog).getByRole("button", { name: "Refuser" }));
    expect(await screen.findByText("Congé de Samuel Nkodo refusé.")).toBeInTheDocument();
    const rows = (h.world as unknown as { rows: Record<string, { id: string; status: string }[]> }).rows.leave!;
    expect(rows.map((l) => l.status)).toEqual(["APPROVED", "REJECTED", "APPROVED"]);
  });

  it("technician sees leave without decisions", async () => {
    renderInWorkspace(<InsightsHr />, setup({ email: "tec@demo.cm" }));
    const leave = await screen.findByRole("table", { name: "Demandes de congé" });
    expect(await within(leave).findAllByText("En attente")).toHaveLength(2);
    expect(within(leave).queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("insights: compliance", () => {
  it("project manager decides checklist items; guarantee expiry alerts; register is desktop for writes", async () => {
    renderInWorkspace(<InsightsCompliance />, setup({ email: "cp@demo.cm" }));
    expect(await screen.findByText("1 exigence(s) obligatoire(s) traitée(s) sur 3.")).toBeInTheDocument();
    expect(screen.getByText("1 exigence obligatoire non conforme.")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Statut de l'exigence Attestation de non-redevance CNPS"), "COMPLIANT");
    expect(await screen.findByText("« Attestation de non-redevance CNPS » : Conforme.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("1 exigence obligatoire non conforme.")).not.toBeInTheDocument());
    const g = await screen.findByRole("table", { name: "Cautions bancaires" });
    expect(await within(g).findByText("Expire sous 30 jours")).toBeInTheDocument();
    expect(within(g).getByText("Mainlevée")).toBeInTheDocument();
    expect(within(g).getByText("Immeuble R+4 Bonapriso")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Disponible dans l'application de bureau" })).toBeInTheDocument();
  });
});
