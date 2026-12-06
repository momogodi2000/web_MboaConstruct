"use client";
import { RouteError } from "@/presentation/access/route-error";

/** Error boundary of every page under a locale (server render or client failure). */
export default function LocaleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError error={error} reset={reset} />;
}
