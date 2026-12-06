"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Alert, Button, Card } from "@/presentation/design-system/components";
import { useContainer } from "@/presentation/hooks/use-container";

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob((value + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

const toB64 = (buf: ArrayBuffer | null) =>
  buf
    ? btoa(String.fromCharCode(...new Uint8Array(buf)))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "")
    : "";

type PushState = "loading" | "unsupported" | "unconfigured" | "off" | "on" | "denied";

/**
 * Browser push (W8). Offered only when the server publishes a VAPID public key; otherwise the
 * card says push is not configured. The service worker never caches authenticated data.
 */
export function WebPushToggle() {
  const t = useTranslations("push");
  const c = useContainer();
  const [state, setState] = useState<PushState>("loading");
  const [key, setKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const run = async (): Promise<PushState> => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return "unsupported";
      const k = await c.notifications.webPushPublicKey().catch(() => null);
      if (!k) return "unconfigured";
      setKey(k);
      if (Notification.permission === "denied") return "denied";
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      return sub ? "on" : "off";
    };
    run().then(
      (s) => alive && setState(s),
      () => alive && setState("unsupported"),
    );
    return () => {
      alive = false;
    };
  }, [c]);
  const enable = async () => {
    setError(null);
    try {
      if (!key) return;
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(key) });
      await c.notifications.subscribePush({ endpoint: sub.endpoint, keys: { p256dh: toB64(sub.getKey("p256dh")), auth: toB64(sub.getKey("auth")) } });
      setState("on");
    } catch {
      setError(t("failed"));
    }
  };
  const disable = async () => {
    setError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await c.notifications.unsubscribePush(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } catch {
      setError(t("failed"));
    }
  };
  return (
    <Card title={t("title")}>
      <p data-push-state={state}>{t(`state.${state}`)}</p>
      {error && <Alert tone="danger" role="alert">{error}</Alert>}
      {state === "off" && <Button onClick={enable}>{t("enable")}</Button>}
      {state === "on" && (
        <Button variant="secondary" onClick={disable}>
          {t("disable")}
        </Button>
      )}
    </Card>
  );
}
