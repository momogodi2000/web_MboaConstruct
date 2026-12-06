import localFont from "next/font/local";

/**
 * Self-hosted brand fonts through next/font: preloaded, `font-display: swap`, and a metric-
 * adjusted fallback (size-adjust) so text does not shift when the font arrives. Latin subset
 * (covers French) of the variable files from @fontsource-variable 5.3.0, SIL OFL 1.1 (see
 * fonts/LICENSE-*.txt). No call to Google at run time.
 */
export const montserrat = localFont({
  src: "./fonts/montserrat-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--ce-font-montserrat",
  adjustFontFallback: "Arial",
  fallback: ["Segoe UI", "Arial", "sans-serif"],
});

export const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--ce-font-inter",
  adjustFontFallback: "Arial",
  fallback: ["Segoe UI", "Arial", "sans-serif"],
});

export const fontVariables = `${montserrat.variable} ${inter.variable}`;
