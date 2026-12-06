import { type ReactNode } from "react";
import { getLocale } from "next-intl/server";
import { analyticsId } from "@/di/config";
import { hasSession, publicContainer } from "@/di/server";
import { PublicShell } from "@/presentation/shells/public-shell";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const c = publicContainer(locale);
  const legal = await c.catalog.legalIdentity().catch(() => null);
  return (
    <PublicShell legal={legal} signedIn={await hasSession()} measurementId={analyticsId()}>
      {children}
    </PublicShell>
  );
}
