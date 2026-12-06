import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { ResetConfirmForm } from "@/presentation/auth/reset-forms";

export default async function ResetConfirmPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <Suspense>
      <ResetConfirmForm />
    </Suspense>
  );
}
