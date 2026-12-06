import { type ReactNode } from "react";
import { getLocale } from "next-intl/server";
import { hasSession, serverContainer } from "@/di/server";
import { PublicShell } from "@/presentation/shells/public-shell";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const c = await serverContainer(locale);
  const legal = await c.catalog.legalIdentity().catch(() => null);
  return (
    <PublicShell legal={legal} signedIn={await hasSession()}>
      {children}
    </PublicShell>
  );
}
