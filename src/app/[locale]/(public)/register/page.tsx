import { publicMetadata } from "@/presentation/seo/metadata";
import { setRequestLocale } from "next-intl/server";
import { RegisterForm } from "@/presentation/auth/register-form";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/register", "auth.register", { titleKey: "title", descriptionKey: "metaDescription" });
}

export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <RegisterForm />;
}
