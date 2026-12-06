export type Locale = "fr" | "en";
export const LOCALES: readonly Locale[] = ["fr", "en"];
export const DEFAULT_LOCALE: Locale = "fr";
export const isLocale = (value: string | undefined | null): value is Locale => value === "fr" || value === "en";
/** Picks the French or English variant of a bilingual pair returned by the API. */
export const pickLang = (locale: Locale, fr: string | null | undefined, en: string | null | undefined): string =>
  (locale === "en" ? en || fr : fr || en) ?? "";
