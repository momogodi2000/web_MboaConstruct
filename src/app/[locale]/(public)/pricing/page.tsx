import { getTranslations, setRequestLocale } from "next-intl/server";
import { serverContainer } from "@/di/server";
import { Alert } from "@/presentation/design-system/components";
import { PricingTable } from "@/presentation/public/pricing-table";

export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("pricing");
  const c = await serverContainer(locale);
  const plans = await c.catalog.plans().catch(() => null);
  return (
    <div className="ce-container ce-section ce-stack">
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      {plans ? <PricingTable plans={plans} /> : <Alert tone="warning" title={t("unavailableTitle")}>{t("unavailable")}</Alert>}
      <p className="ce-small ce-muted">{t("paymentNote")}</p>
    </div>
  );
}
