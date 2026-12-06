import { defineRouting } from "next-intl/routing";

/** French by default, English available on every page (OVR-05). */
export const routing = defineRouting({
  locales: ["fr", "en"],
  defaultLocale: "fr",
  localePrefix: "always",
});
