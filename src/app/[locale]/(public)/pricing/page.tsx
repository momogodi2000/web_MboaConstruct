import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { publicConfig } from "@/di/config";
import { publicContainer } from "@/di/server";
import { type Plan } from "@/domain/catalog/types";
import { localizedUrl } from "@/domain/site/routes";
import { breadcrumbLd, faqLd } from "@/domain/site/structured-data";
import { Alert } from "@/presentation/design-system/components";
import { PricingTable } from "@/presentation/public/pricing-table";
import { JsonLd } from "@/presentation/seo/json-ld";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/pricing", "pricing");
}

/** Questions answered from the catalog itself (a question is left out when the data is missing). */
function faqEntries(t: Awaited<ReturnType<typeof getTranslations>>, plans: readonly Plan[] | null) {
  const out: { question: string; answer: string }[] = [];
  const free = plans?.find((p) => p.tierRank === 0 && Number(p.priceMonthly) === 0);
  if (free) out.push({ question: t("faq.free.q"), answer: t("faq.free.a", { plan: free.name }) });
  out.push({ question: t("faq.payment.q"), answer: t("faq.payment.a") });
  const offline = plans?.filter((p) => p.offlineGraceDays !== null) ?? [];
  if (offline.length) {
    const days = offline.map((p) => p.offlineGraceDays as number);
    out.push({ question: t("faq.offline.q"), answer: t("faq.offline.a", { min: Math.min(...days), max: Math.max(...days) }) });
  }
  out.push({ question: t("faq.account.q"), answer: t("faq.account.a") });
  out.push({ question: t("faq.currency.q"), answer: t("faq.currency.a") });
  return out;
}

export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("pricing");
  const tp = await getTranslations("public.nav");
  const c = publicContainer(locale);
  const plans = await c.catalog.plans().catch(() => null);
  const faq = faqEntries(t, plans);
  const site = publicConfig.siteUrl;
  return (
    <div className="ce-container ce-section ce-stack">
      <JsonLd
        data={[
          breadcrumbLd([
            { name: "ConstructEase Pro", url: localizedUrl(site, locale, "") },
            { name: tp("pricing"), url: localizedUrl(site, locale, "/pricing") },
          ]),
          faqLd(faq),
        ]}
      />
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      {/* Separate hydration unit (see PublicShell): the cards do not block the rest of the page. */}
      <Suspense>{plans ? <PricingTable plans={plans} /> : <Alert tone="warning" title={t("unavailableTitle")}>{t("unavailable")}</Alert>}</Suspense>
      <p className="ce-small ce-muted">{t("paymentNote")}</p>
      <section className="ce-stack" aria-labelledby="pricing-faq">
        <h2 id="pricing-faq">{t("faqTitle")}</h2>
        {faq.map((e) => (
          <details key={e.question} className="ce-card ce-card--plain">
            <summary>
              <strong>{e.question}</strong>
            </summary>
            <p>{e.answer}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
