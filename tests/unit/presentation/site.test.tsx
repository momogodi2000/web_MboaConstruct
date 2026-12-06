import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Plan } from "@/domain/catalog/types";
import { ConsentManager, ConsentSettingsButton } from "@/presentation/analytics/consent-manager";
import { PageLoading, RouteError } from "@/presentation/access/route-error";
import { PricingTable } from "@/presentation/public/pricing-table";
import { RoiWorksheet } from "@/presentation/public/roi-worksheet";
import { webManifest } from "@/presentation/pwa/manifest";
import { activateWaiting, ServiceWorkerRegistrar } from "@/presentation/pwa/sw-registrar";
import { renderUI } from "../harness";

const plan = (over: Partial<Plan>): Plan => ({
  code: "PLAN_ESSENTIEL", name: "Essentiel", description: "", priceMonthly: "25000.00", priceYearly: "250000.00", currency: "XAF",
  priceXofMonthly: null, priceXofYearly: null, trialDays: 14, maxProjects: 5, maxMembers: 10, maxStorageGb: 20,
  fullSeats: 3, lightSeats: 5, externalGuests: 10, offlineGraceDays: 14, tierRank: 1, isRecommended: false, supportTier: "", ...over,
});

type W = Window & Record<string, unknown> & { dataLayer?: unknown[]; gtag?: unknown };
const w = () => window as unknown as W;

describe("GA4 consent manager", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete w().gtag;
    delete w().dataLayer;
    document.head.querySelectorAll("script[src*='googletagmanager']").forEach((s) => s.remove());
  });

  it("renders nothing and loads nothing without a measurement ID", () => {
    renderUI(<ConsentManager measurementId={null} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.querySelector("script[src*='googletagmanager']")).toBeNull();
  });

  it("asks first; reject stores the refusal and loads nothing", async () => {
    renderUI(<ConsentManager measurementId="G-UNIT1234" />);
    const dialog = await screen.findByRole("dialog", { name: "Mesure d'audience" });
    expect(document.querySelector("script[src*='googletagmanager']")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Tout refuser" }));
    expect(dialog).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem("ce_consent")!)).toMatchObject({ analytics: false, version: 1 });
    expect(document.querySelector("script[src*='googletagmanager']")).toBeNull();
    expect(w()["ga-disable-G-UNIT1234"]).toBe(true);
  });

  it("accept loads gtag once with Consent Mode defaults denied, then a page view", async () => {
    renderUI(<ConsentManager measurementId="G-UNIT1234" />);
    await userEvent.click(await screen.findByRole("button", { name: "Tout accepter" }));
    await waitFor(() => expect(document.querySelector("script[src*='googletagmanager']")).not.toBeNull());
    expect(document.querySelector("script[src*='googletagmanager']")!.getAttribute("src")).toBe("https://www.googletagmanager.com/gtag/js?id=G-UNIT1234");
    const calls = w().dataLayer!.map((a) => Array.from(a as ArrayLike<unknown>));
    expect(calls[0]).toEqual(["consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" }]);
    expect(calls[1]).toEqual(["consent", "update", expect.objectContaining({ analytics_storage: "granted", ad_storage: "denied" })]);
    expect(calls.some((c) => c[0] === "event" && c[1] === "page_view")).toBe(true);
    expect(w()["ga-disable-G-UNIT1234"]).toBe(false);
  });

  it("customize, then reopen from the footer control and withdraw", async () => {
    window.localStorage.setItem("ce_consent", JSON.stringify({ analytics: true, decidedAt: new Date().toISOString(), version: 1 }));
    document.cookie = "_ga=GA1.1.123; Path=/";
    renderUI(
      <>
        <ConsentManager measurementId="G-UNIT1234" />
        <ConsentSettingsButton label="Gérer les traceurs" />
      </>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Gérer les traceurs" }));
    const box = await screen.findByLabelText("Mesure d'audience (Google Analytics 4)");
    expect(box).toBeChecked();
    await userEvent.click(box);
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer mes choix" }));
    expect(JSON.parse(window.localStorage.getItem("ce_consent")!).analytics).toBe(false);
    expect(document.cookie).not.toContain("_ga=");
  });

  it("customize without ticking analytics is a refusal", async () => {
    renderUI(<ConsentManager measurementId="G-UNIT1234" />);
    await userEvent.click(await screen.findByRole("button", { name: "Personnaliser" }));
    expect(screen.getByLabelText(/Strictement nécessaires/)).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer mes choix" }));
    expect(JSON.parse(window.localStorage.getItem("ce_consent")!).analytics).toBe(false);
  });
});

describe("service worker registrar", () => {
  afterEach(() => {
    Object.defineProperty(navigator, "serviceWorker", { value: undefined, configurable: true });
  });

  it("asks the waiting worker to take over", () => {
    const postMessage = vi.fn();
    expect(activateWaiting(null)).toBe(false);
    expect(activateWaiting({ waiting: null } as unknown as ServiceWorkerRegistration)).toBe(false);
    expect(activateWaiting({ waiting: { postMessage } } as unknown as ServiceWorkerRegistration)).toBe(true);
    expect(postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
  });

  it("registers /sw.js and offers the update when a new version waits", async () => {
    const postMessage = vi.fn();
    const listeners: Record<string, () => void> = {};
    const reg = { waiting: { postMessage }, installing: null, addEventListener: vi.fn() };
    const register = vi.fn().mockResolvedValue(reg);
    Object.defineProperty(navigator, "serviceWorker", {
      value: { register, controller: {}, addEventListener: (n: string, f: () => void) => (listeners[n] = f), removeEventListener: vi.fn() },
      configurable: true,
    });
    renderUI(<ServiceWorkerRegistrar enabled />);
    expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
    await screen.findByText("Une nouvelle version du portail est disponible.");
    await userEvent.click(screen.getByRole("button", { name: "Mettre à jour" }));
    expect(postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
  });

  it("can be postponed, and does nothing when disabled", async () => {
    const reg = { waiting: { postMessage: vi.fn() }, installing: null, addEventListener: vi.fn() };
    const register = vi.fn().mockResolvedValue(reg);
    Object.defineProperty(navigator, "serviceWorker", { value: { register, controller: {}, addEventListener: vi.fn(), removeEventListener: vi.fn() }, configurable: true });
    const { unmount } = renderUI(<ServiceWorkerRegistrar enabled={false} />);
    expect(register).not.toHaveBeenCalled();
    unmount();
    renderUI(<ServiceWorkerRegistrar enabled />);
    await userEvent.click(await screen.findByRole("button", { name: "Plus tard" }));
    expect(screen.queryByText("Une nouvelle version du portail est disponible.")).toBeNull();
  });

  it("shows the prompt when an update installs during the visit", async () => {
    let updatefound: () => void = () => undefined;
    let statechange: () => void = () => undefined;
    const next = { state: "installing", addEventListener: (_: string, f: () => void) => (statechange = f) };
    const reg = { waiting: null as unknown, installing: next, addEventListener: (_: string, f: () => void) => (updatefound = f) };
    Object.defineProperty(navigator, "serviceWorker", { value: { register: vi.fn().mockResolvedValue(reg), controller: {}, addEventListener: vi.fn(), removeEventListener: vi.fn() }, configurable: true });
    renderUI(<ServiceWorkerRegistrar enabled />);
    await waitFor(() => expect(updatefound).not.toBeUndefined());
    await act(async () => {
      await Promise.resolve();
      updatefound();
      next.state = "installed";
      statechange();
    });
    expect(await screen.findByText("Une nouvelle version du portail est disponible.")).toBeInTheDocument();
  });
});

describe("public widgets", () => {
  it("pricing table switches the currency zone and never converts", async () => {
    renderUI(<PricingTable plans={[plan({}), plan({ code: "PLAN_ENTREPRISE", name: "Entreprise", priceMonthly: "0.00", priceYearly: "0.00", tierRank: 4 }), plan({ code: "PLAN_XOF", name: "Zone", priceXofMonthly: "26000.00" })]} />);
    // jsdom applies no CSS: read the variant the controls select (data-zone/data-cycle).
    const shown = (code: string) => {
      const box = document.querySelector(".ce-pricing") as HTMLElement;
      return document.querySelector(`[data-plan="${code}"] .ce-price-variant[data-zone="${box.dataset.zone}"][data-cycle="${box.dataset.cycle}"]`)!.textContent;
    };
    expect(shown("PLAN_ESSENTIEL")).toMatch(/25\s000/);
    await userEvent.selectOptions(screen.getByLabelText("Pays de facturation"), "SN");
    expect(shown("PLAN_ESSENTIEL")).toContain("Prix non publié dans cette devise");
    expect(shown("PLAN_XOF")).toMatch(/26\s000\sXOF/);
    expect(shown("PLAN_ENTREPRISE")).toContain("Sur devis");
    await userEvent.click(screen.getByLabelText("Annuel"));
    expect(shown("PLAN_XOF")).toContain("Prix non publié dans cette devise");
  });

  it("ROI worksheet restates the inputs", async () => {
    renderUI(<RoiWorksheet />);
    await userEvent.type(screen.getByLabelText("Nombre d'utilisateurs"), "2");
    await userEvent.type(screen.getByLabelText(/Heures gagnées/), "3");
    await userEvent.type(screen.getByLabelText("Coût horaire chargé d'une personne"), "1000");
    expect(screen.getByText("26")).toBeInTheDocument();
    expect(screen.getAllByText(/26\s000\sXAF/)).toHaveLength(2);
    expect(screen.getByText(/4,33 semaines/)).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("route error and loading screens", async () => {
    const reset = vi.fn();
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    renderUI(<RouteError error={Object.assign(new Error("secret server detail"), { digest: "abc123" })} reset={reset} />);
    expect(screen.getByText("Référence de l'erreur : abc123")).toBeInTheDocument();
    expect(screen.queryByText(/secret server detail/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(reset).toHaveBeenCalled();
    spy.mockRestore();
    renderUI(<PageLoading />);
    expect(screen.getByRole("status")).toHaveTextContent("Chargement…");
  });

  it("manifest per locale", () => {
    const m = webManifest("en", { description: "d", shortcutWorkspace: "w", shortcutHelp: "p" });
    expect(m).toMatchObject({ id: "/en", start_url: "/en", display: "standalone", lang: "en" });
    expect(m.icons.filter((i) => i.purpose === "maskable")).toHaveLength(2);
  });
});
