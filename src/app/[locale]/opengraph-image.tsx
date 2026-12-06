import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";
import { routing } from "@/presentation/i18n/routing";

export const alt = "ConstructEase Pro";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/** Social sharing card per locale (brand navy, emblem, tagline from the translations). */
export default async function OpenGraphImage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale: routing.locales.includes(locale as "fr") ? locale : "fr", namespace: "meta" });
  const icon = await readFile(join(process.cwd(), "public/icons/icon-512.png"));
  const src = `data:image/png;base64,${icon.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 56, padding: 72, background: "#052651", color: "#ffffff" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} width={300} height={300} alt="" style={{ borderRadius: 36 }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 680 }}>
          <div style={{ fontSize: 68, fontWeight: 700 }}>ConstructEase Pro</div>
          <div style={{ fontSize: 34, lineHeight: 1.3, color: "#dbe7f6" }}>{t("ogTagline")}</div>
          <div style={{ display: "flex", width: 160, height: 10, background: "#f89e14", borderRadius: 5 }} />
        </div>
      </div>
    ),
    size,
  );
}
