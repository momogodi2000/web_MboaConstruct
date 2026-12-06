import { PRIVATE_METADATA } from "@/presentation/seo/metadata";
import { AllClientMessages } from "@/presentation/i18n/client-messages";
import { type ReactNode } from "react";
import { displayName } from "@/domain/identity/types";
import { AccountShell } from "@/presentation/account/account-shell";
import { loadOrSignIn } from "../_lib/server";

export const dynamic = "force-dynamic";
export const metadata = PRIVATE_METADATA;

export default async function AccountLayout({ children }: { children: ReactNode }) {
  const me = await loadOrSignIn((c) => c.account.me(), "/account");
  return (
    <AllClientMessages>
      <AccountShell name={displayName(me)} email={me.email} isPlatformAdmin={!!me.platformRole}>
        {children}
      </AccountShell>
    </AllClientMessages>
  );
}
