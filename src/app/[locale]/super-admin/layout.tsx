import { PRIVATE_METADATA } from "@/presentation/seo/metadata";
import { AllClientMessages } from "@/presentation/i18n/client-messages";
import { type ReactNode } from "react";
import { displayName } from "@/domain/identity/types";
import { PlatformProvider } from "@/presentation/platform/platform-context";
import { PlatformShell } from "@/presentation/shells/platform-shell";
import { loadOrSignIn } from "../_lib/server";

export const dynamic = "force-dynamic";
export const metadata = PRIVATE_METADATA;

/** Super Admin console (web-only, ConstructEase staff): WE §6.1, Phase C. */
export default async function SuperAdminLayout({ children }: { children: ReactNode }) {
  const me = await loadOrSignIn((c) => c.account.me(), "/super-admin");
  return (
    <AllClientMessages>
      <PlatformProvider userId={me.id} name={displayName(me)} email={me.email} platformRole={me.platformRole}>
        <PlatformShell>{children}</PlatformShell>
      </PlatformProvider>
    </AllClientMessages>
  );
}
