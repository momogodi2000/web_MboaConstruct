import { PRIVATE_METADATA } from "@/presentation/seo/metadata";
import { setRequestLocale } from "next-intl/server";
import { ResetRequestForm } from "@/presentation/auth/reset-forms";

export const metadata = PRIVATE_METADATA;

export default async function ResetPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ResetRequestForm />;
}
