import { getLocale } from "next-intl/server";
import { type Container } from "@/di/container";
import { serverContainer } from "@/di/server";
import { isDomainError } from "@/domain/shared/errors";
import { redirect } from "@/presentation/i18n/navigation";

/** Runs a server-side read; an expired or missing session sends the user to sign-in. */
export async function loadOrSignIn<T>(fn: (c: Container) => Promise<T>, next: string): Promise<T> {
  const locale = await getLocale();
  const c = await serverContainer(locale);
  try {
    return await fn(c);
  } catch (e) {
    if (isDomainError(e) && e.kind === "unauthenticated") {
      redirect({ href: `/login?reason=expired&next=${encodeURIComponent(next)}`, locale });
    }
    throw e;
  }
}
