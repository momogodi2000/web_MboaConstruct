"use client";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { sceneBounds } from "@/domain/insights/rules";
import { type BimElement } from "@/domain/insights/types";
import { Button } from "@/presentation/design-system/components";

/** Brand-derived palette per element type (graphics only; the table carries the same data). */
const PALETTE = [0x05488c, 0xf89e14, 0x2e7d32, 0x8e24aa, 0x00838f, 0x6d4c41, 0xc62828, 0x546e7a];
const colourFor = (type: string) => PALETTE[[...type].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % PALETTE.length]!;

type ViewerHandle = { setStorey: (s: string) => void; reset: () => void; dispose: () => void };

/**
 * Light 3D viewer (M10-01/M10-02): one box per IFC element from its bounding box, orbit / zoom /
 * pan with mouse or arrow keys, storey isolation. three.js loads only when this component mounts.
 * Without WebGL it says so; the element table next to it is the accessible equivalent.
 */
export default function BimViewer({ elements, storey, label }: { elements: readonly BimElement[]; storey: string; label: string }) {
  const t = useTranslations("insights.bim");
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<ViewerHandle | null>(null);
  const storeyRef = useRef(storey);
  const [state, setState] = useState<"loading" | "ready" | "unsupported" | "empty">("loading");

  useEffect(() => {
    let cancelled = false;
    const el = host.current;
    const bounds = sceneBounds(elements);
    if (!el || !bounds) {
      setState("empty");
      return;
    }
    (async () => {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
      if (cancelled) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true });
      } catch {
        setState("unsupported");
        return;
      }
      const width = el.clientWidth || 640;
      const height = 360;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.domElement.setAttribute("aria-hidden", "true");
      el.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xf4f6f9);
      const camera = new THREE.PerspectiveCamera(45, width / height, bounds.size / 1000, bounds.size * 20);
      camera.up.set(0, 0, 1); // IFC models are Z-up
      scene.add(new THREE.AmbientLight(0xffffff, 0.7));
      const sun = new THREE.DirectionalLight(0xffffff, 0.8);
      sun.position.set(bounds.size, -bounds.size, bounds.size * 2);
      scene.add(sun);
      const meshes: InstanceType<typeof THREE.Mesh>[] = [];
      for (const e of elements) {
        if (!e.box) continue;
        const size = e.box.max.map((v, i) => Math.max(v - e.box!.min[i]!, 0.02));
        const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: colourFor(e.type), transparent: true, opacity: 0.85 }));
        mesh.position.set((e.box.min[0] + e.box.max[0]) / 2, (e.box.min[1] + e.box.max[1]) / 2, (e.box.min[2] + e.box.max[2]) / 2);
        mesh.userData.storey = e.storey;
        meshes.push(mesh);
        scene.add(mesh);
      }
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.listenToKeyEvents(el);
      const [cx, cy, cz] = bounds.center;
      const reset = () => {
        camera.position.set(cx + bounds.size * 1.2, cy - bounds.size * 1.4, cz + bounds.size * 0.9);
        controls.target.set(cx, cy, cz);
        controls.update();
      };
      const render = () => renderer.render(scene, camera);
      controls.addEventListener("change", render);
      const setStorey = (s: string) => {
        for (const m of meshes) m.visible = !s || m.userData.storey === s;
        render();
      };
      reset();
      setStorey(storeyRef.current);
      handle.current = {
        setStorey,
        reset: () => {
          reset();
          render();
        },
        dispose: () => {
          controls.dispose();
          for (const m of meshes) {
            m.geometry.dispose();
            (m.material as InstanceType<typeof THREE.Material>).dispose();
          }
          renderer.dispose();
          renderer.domElement.remove();
        },
      };
      setState("ready");
    })().catch(() => !cancelled && setState("unsupported"));
    return () => {
      cancelled = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, [elements]);

  useEffect(() => {
    storeyRef.current = storey;
    handle.current?.setStorey(storey);
  }, [storey]);

  return (
    <div>
      <div
        ref={host}
        role="img"
        aria-label={label}
        tabIndex={state === "ready" ? 0 : undefined}
        data-viewer-state={state}
        className="ce-bim-viewer"
        style={{ minHeight: state === "ready" ? 360 : undefined, border: "1px solid var(--ce-border)", borderRadius: "var(--ce-radius-md)", overflow: "hidden" }}
      />
      {state !== "ready" && <p className="ce-muted">{t(`viewer_${state}`)}</p>}
      {state === "ready" && (
        <div className="ce-row" style={{ gap: 12, marginTop: 8, alignItems: "center" }}>
          <Button size="small" variant="secondary" onClick={() => handle.current?.reset()}>
            {t("resetView")}
          </Button>
          <span className="ce-muted">{t("controls")}</span>
        </div>
      )}
    </div>
  );
}
