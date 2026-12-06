import { publicMetadata } from "@/presentation/seo/metadata";
import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { LoginForm } from "@/presentation/auth/login-form";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/login", "auth.login", { titleKey: "title", descriptionKey: "metaDescription" });
}

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
