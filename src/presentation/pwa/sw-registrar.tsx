"use client";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

/** Asks a waiting service worker to take over; the page reloads once it controls the page. */
export function activateWaiting(reg: ServiceWorkerRegistration | null | undefined): boolean {
  if (!reg?.waiting) return false;
  reg.waiting.postMessage({ type: "SKIP_WAITING" });
  return true;
}

/**
 * Registers /sw.js (production builds only: dev chunks are not content-hashed) and shows an
 * "update available" prompt when a new version is installed and waiting. Nothing is forced:
 * the user picks the moment, so unsaved work is never lost to a reload.
 */
export function ServiceWorkerRegistrar({ enabled = process.env.NODE_ENV === "production" }: { enabled?: boolean }) {
  const t = useTranslations("pwa");
  const [waiting, setWaiting] = useState<ServiceWorkerRegistration | null>(null);
  const reloading = useRef(false);

  useEffect(() => {
    if (!enabled || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    let cancelled = false;
    const onControllerChange = () => {
      if (reloading.current) window.location.reload();
    };
    sw.addEventListener("controllerchange", onControllerChange);
    // After the load event: installing the worker (it fetches the offline pages and icons)
    // must not compete with the page's own loading and hydration.
    const register = () =>
      sw
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          if (cancelled) return;
          // A version may already be waiting (installed during an earlier visit).
          if (reg.waiting && sw.controller) setWaiting(reg);
          reg.addEventListener("updatefound", () => {
            const next = reg.installing;
            next?.addEventListener("statechange", () => {
              if (next.state === "installed" && sw.controller) setWaiting(reg);
            });
          });
        })
        .catch(() => undefined);
    if (document.readyState === "complete") void register();
    else window.addEventListener("load", register, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener("load", register);
      sw.removeEventListener("controllerchange", onControllerChange);
    };
  }, [enabled]);

  if (!waiting) return null;
  return (
    <div className="ce-update-prompt" role="status" aria-live="polite">
      <p>{t("updateAvailable")}</p>
      <div className="ce-row">
        <button
          type="button"
          className="ce-button ce-button--small"
          onClick={() => {
            reloading.current = true;
            if (!activateWaiting(waiting)) window.location.reload();
          }}
        >
          {t("updateNow")}
        </button>
        <button type="button" className="ce-button ce-button--ghost ce-button--small" onClick={() => setWaiting(null)}>
          {t("later")}
        </button>
      </div>
    </div>
  );
}
