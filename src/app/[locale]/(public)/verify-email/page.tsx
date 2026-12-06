import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { VerifyEmail } from "@/presentation/auth/verify-email";

export default async function VerifyEmailPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <Suspense>
      <VerifyEmail />
    </Suspense>
  );
}
