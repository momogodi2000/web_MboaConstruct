"use client";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

/**
 * Route-level error screen: a plain message and a retry. The error's text is not shown (it may
 * be a server message); only Next's opaque digest is, so support can find the server log.
 */
export function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errors");
  useEffect(() => {
    // Keep a trace for the developer console; nothing is sent anywhere.
    console.error(error);
  }, [error]);
  return (
    <div className="ce-container ce-section ce-stack" style={{ maxWidth: 640 }} role="alert">
      <h1>{t("generic.title")}</h1>
      <p>{t("generic.body")}</p>
      {error.digest && <p className="ce-small ce-muted">{t("reference", { digest: error.digest })}</p>}
      <p>
        <button type="button" className="ce-button" onClick={reset}>
          {t("retry")}
        </button>
      </p>
    </div>
  );
}

/** Route-level loading state (shown while a server page streams in). */
export function PageLoading() {
  const t = useTranslations("common");
  return (
    <div className="ce-container ce-section ce-stack" aria-busy="true">
      <p className="ce-sr-only" role="status">
        {t("loading")}
      </p>
      <div className="ce-skeleton" style={{ height: 32, width: "40%" }} />
      <div className="ce-skeleton" style={{ height: 16, width: "80%" }} />
      <div className="ce-skeleton" style={{ height: 16, width: "70%" }} />
      <div className="ce-skeleton" style={{ height: 160 }} />
    </div>
  );
}
