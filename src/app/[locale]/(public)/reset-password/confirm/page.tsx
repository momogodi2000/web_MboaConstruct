import { PRIVATE_METADATA } from "@/presentation/seo/metadata";
import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { ResetConfirmForm } from "@/presentation/auth/reset-forms";

export const metadata = PRIVATE_METADATA;

export default async function ResetConfirmPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <Suspense>
      <ResetConfirmForm />
    </Suspense>
  );
}
