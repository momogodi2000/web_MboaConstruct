"use client";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/presentation/i18n/navigation";

export function LanguageSwitcher({ tone = "light" }: { tone?: "light" | "dark" }) {
  const locale = useLocale();
  const t = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const other = locale === "fr" ? "en" : "fr";
  const query = search.toString();
  return (
    <button
      type="button"
      className={tone === "dark" ? "ce-button ce-button--small ce-button--secondary" : "ce-button ce-button--small ce-button--ghost"}
      style={tone === "light" ? { color: "#ffffff", borderColor: "rgba(255,255,255,.5)" } : undefined}
      lang={other}
      aria-label={`${other === "en" ? "English" : "Français"} (${t("switchLanguage")})`}
      onClick={() => router.replace(`${pathname}${query ? `?${query}` : ""}`, { locale: other })}
    >
      {other === "en" ? "English" : "Français"}
    </button>
  );
}
