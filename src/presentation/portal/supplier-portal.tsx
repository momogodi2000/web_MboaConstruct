"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { canQuote } from "@/domain/supplier-portal/rules";
import { type CatalogInput, type CatalogItem, type ProfileInput, type QuotationInput, type Rfq, type SupplierProfile } from "@/domain/supplier-portal/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, DefinitionList, PageHeader } from "@/presentation/design-system/components";
import { CheckboxField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { formatDate, formatDateTime, statusTone } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

const KEY = ["supplier-portal"];
const EMPTY_ITEM: CatalogInput = { sku: "", name: "", description: "", unit: "", unitPrice: "", minOrderQty: "", leadTimeDays: "", isAvailable: true };
const EMPTY_QUOTE: QuotationInput = { totalAmount: "", validUntil: "", deliveryDays: "", paymentTerms: "", notes: "" };
const amount = (v: string, currency: string, locale: string) => `${Number(v).toLocaleString(locale === "fr" ? "fr-FR" : "en-GB", { maximumFractionDigits: 2 })} ${currency}`;

function Profile({ profile }: { profile: SupplierProfile }) {
  const t = useTranslations("supplierPortal");
  const c = useContainer();
  const [form, setForm] = useState<ProfileInput>({
    contactName: profile.contactName,
    contactEmail: profile.contactEmail,
    contactPhone: profile.contactPhone,
    address: profile.address,
    city: profile.city,
    paymentTermsDays: profile.paymentTermsDays == null ? "" : String(profile.paymentTermsDays),
  });
  const [saved, setSaved] = useState(false);
  const save = useApiMutation(() => c.supplierPortal.updateProfile(form), [KEY], () => setSaved(true));
  const fields = useFieldErrors(save.lastError);
  const set = (k: keyof ProfileInput, v: string) => {
    setSaved(false);
    setForm({ ...form, [k]: v });
  };
  return (
    <Card title={t("profile")}>
      <DefinitionList
        items={[
          [t("company"), profile.name],
          [t("approval"), <Badge key="a" tone={profile.isApproved ? "success" : "warning"}>{profile.isApproved ? t("approved") : t("pendingApproval")}</Badge>],
          [t("formality"), profile.formalityStatus ? t(`formality_${profile.formalityStatus}`) : "—"],
          [t("region"), profile.regionName || "—"],
          [t("rating"), profile.rating ?? t("noRating")],
        ]}
      />
      <p className="ce-small ce-muted">{t("profileNote")}</p>
      <form
        className="ce-stack"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined);
        }}
      >
        <TextField label={t("contactName")} value={form.contactName} onChange={(e) => set("contactName", e.target.value)} autoComplete="name" />
        <TextField label={t("contactEmail")} type="email" value={form.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} error={fields.contact_email ? t("emailInvalid") : undefined} autoComplete="email" />
        <TextField label={t("contactPhone")} type="tel" value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} error={fields.contact_phone ? t("phoneInvalid") : undefined} autoComplete="tel" />
        <TextField label={t("address")} value={form.address} onChange={(e) => set("address", e.target.value)} autoComplete="street-address" />
        <TextField label={t("city")} value={form.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" />
        <TextField label={t("paymentTermsDays")} inputMode="numeric" value={form.paymentTermsDays} onChange={(e) => set("paymentTermsDays", e.target.value)} error={fields.payment_terms_days ? t("daysInvalid") : undefined} />
        <MutationError error={save.lastError} inlineFields={["contact_email", "contact_phone", "payment_terms_days"]} />
        {saved && (
          <Alert tone="success" role="status">
            {t("profileSaved")}
          </Alert>
        )}
        <div>
          <Button type="submit" busy={save.isPending}>
            {t("saveProfile")}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ItemForm({ item, onDone }: { item: CatalogItem | null; onDone: (name: string) => void }) {
  const t = useTranslations("supplierPortal");
  const tc = useTranslations("common");
  const c = useContainer();
  const [form, setForm] = useState<CatalogInput>(
    item ? { sku: item.sku, name: item.name, description: item.description, unit: item.unit, unitPrice: item.unitPrice, minOrderQty: item.minOrderQty, leadTimeDays: item.leadTimeDays == null ? "" : String(item.leadTimeDays), isAvailable: item.isAvailable } : EMPTY_ITEM,
  );
  const save = useApiMutation(() => c.supplierPortal.saveItem(item?.id ?? null, form), [KEY], (r) => onDone(r.name));
  const fields = useFieldErrors(save.lastError);
  const set = (k: keyof CatalogInput, v: string | boolean) => setForm({ ...form, [k]: v });
  return (
    <form
      className="ce-stack"
      aria-label={item ? t("editItemFor", { name: item.name }) : t("newItem")}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      <TextField label={t("itemName")} required value={form.name} onChange={(e) => set("name", e.target.value)} error={fields.name ? t("required") : undefined} />
      <TextField label={t("sku")} value={form.sku} onChange={(e) => set("sku", e.target.value)} />
      <TextField label={t("unit")} required hint={t("unitHint")} value={form.unit} onChange={(e) => set("unit", e.target.value)} error={fields.unit ? t("required") : undefined} />
      <TextField label={t("unitPrice")} required inputMode="decimal" value={form.unitPrice} onChange={(e) => set("unitPrice", e.target.value)} error={fields.unit_price ? t("priceInvalid") : undefined} />
      <TextField label={t("minOrderQty")} inputMode="decimal" value={form.minOrderQty} onChange={(e) => set("minOrderQty", e.target.value)} error={fields.min_order_qty ? t("qtyInvalid") : undefined} />
      <TextField label={t("leadTimeDays")} inputMode="numeric" value={form.leadTimeDays} onChange={(e) => set("leadTimeDays", e.target.value)} error={fields.lead_time_days ? t("daysInvalid") : undefined} />
      <TextAreaField label={t("description")} rows={2} maxLength={2000} value={form.description} onChange={(e) => set("description", e.target.value)} />
      <CheckboxField label={t("available")} checked={form.isAvailable} onChange={(e) => set("isAvailable", e.target.checked)} />
      <MutationError error={save.lastError} inlineFields={["name", "unit", "unit_price", "min_order_qty", "lead_time_days"]} />
      <div className="ce-row" style={{ gap: 8 }}>
        <Button type="submit" busy={save.isPending}>
          {item ? t("saveItem") : t("addItem")}
        </Button>
        <Button variant="secondary" onClick={() => onDone("")}>
          {tc("cancel")}
        </Button>
      </div>
    </form>
  );
}

function Catalog() {
  const t = useTranslations("supplierPortal");
  const locale = useLocale();
  const c = useContainer();
  const [search, setSearch] = useState("");
  const paged = usePaged([...KEY, "catalog", search], (p) => c.supplierPortal.catalog(p, search));
  const [editing, setEditing] = useState<CatalogItem | "new" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const toggle = useApiMutation((i: CatalogItem) => c.supplierPortal.setAvailable(i.id, !i.isAvailable), [KEY], (r) => setNotice(t(r.isAvailable ? "nowAvailable" : "nowUnavailable", { name: r.name })));
  const remove = useApiMutation((i: CatalogItem) => c.supplierPortal.removeItem(i.id).then(() => i), [KEY], (r) => setNotice(t("removed", { name: r.name })));
  return (
    <Card title={t("catalog")} actions={editing ? undefined : <Button onClick={() => setEditing("new")}>{t("newItem")}</Button>}>
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      {editing && (
        <ItemForm
          key={editing === "new" ? "new" : editing.id}
          item={editing === "new" ? null : editing}
          onDone={(name) => {
            setEditing(null);
            if (name) setNotice(t("itemSaved", { name }));
          }}
        />
      )}
      <TextField label={t("searchCatalog")} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
      <PagedTable
        caption={t("catalog")}
        paged={paged}
        rowKey={(i) => i.id}
        empty={t("noItems")}
        columns={[
          { key: "name", header: t("itemName"), cell: (i) => (i.sku ? `${i.name} (${i.sku})` : i.name) },
          { key: "price", header: t("unitPrice"), cell: (i) => `${amount(i.unitPrice, i.currency, locale)} / ${i.unit}` },
          { key: "lead", header: t("leadTimeDays"), cell: (i) => (i.leadTimeDays == null ? "—" : t("daysValue", { n: i.leadTimeDays })) },
          { key: "available", header: t("availability"), cell: (i) => <Badge tone={i.isAvailable ? "success" : "neutral"}>{i.isAvailable ? t("availableShort") : t("unavailableShort")}</Badge> },
          {
            key: "act",
            header: t("actions"),
            cell: (i) => (
              <div className="ce-row" style={{ gap: 4, flexWrap: "wrap" }}>
                <Button size="small" variant="secondary" onClick={() => setEditing(i)} aria-label={t("editItemFor", { name: i.name })}>
                  {t("edit")}
                </Button>
                <Button size="small" variant="secondary" busy={toggle.isPending && toggle.variables?.id === i.id} onClick={() => toggle.mutate(i)} aria-label={t(i.isAvailable ? "markUnavailableFor" : "markAvailableFor", { name: i.name })}>
                  {i.isAvailable ? t("markUnavailable") : t("markAvailable")}
                </Button>
                <Button size="small" variant="danger" busy={remove.isPending && remove.variables?.id === i.id} onClick={() => remove.mutate(i)} aria-label={t("removeFor", { name: i.name })}>
                  {t("remove")}
                </Button>
              </div>
            ),
          },
        ]}
      />
      <MutationError error={toggle.lastError ?? remove.lastError} />
    </Card>
  );
}

function QuoteForm({ rfq, onDone }: { rfq: Rfq; onDone: (reference: string) => void }) {
  const t = useTranslations("supplierPortal");
  const tc = useTranslations("common");
  const c = useContainer();
  const [form, setForm] = useState<QuotationInput>(EMPTY_QUOTE);
  const send = useApiMutation(() => c.supplierPortal.quote(rfq, form), [KEY], (q) => onDone(q.reference || rfq.reference));
  const fields = useFieldErrors(send.lastError);
  const set = (k: keyof QuotationInput, v: string) => setForm({ ...form, [k]: v });
  return (
    <form
      className="ce-stack ce-card"
      style={{ padding: 12 }}
      aria-label={t("quoteFor", { reference: rfq.reference })}
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate(undefined);
      }}
    >
      <h3 style={{ margin: 0 }}>{t("quoteFor", { reference: rfq.reference })}</h3>
      <TextField label={t("totalAmount")} required inputMode="decimal" value={form.totalAmount} onChange={(e) => set("totalAmount", e.target.value)} error={fields.total_amount ? t("priceInvalid") : undefined} />
      <TextField label={t("validUntil")} type="date" value={form.validUntil} onChange={(e) => set("validUntil", e.target.value)} error={fields.valid_until ? t("dateInvalid") : undefined} />
      <TextField label={t("deliveryDays")} inputMode="numeric" value={form.deliveryDays} onChange={(e) => set("deliveryDays", e.target.value)} error={fields.delivery_days ? t("daysInvalid") : undefined} />
      <TextField label={t("paymentTerms")} required value={form.paymentTerms} onChange={(e) => set("paymentTerms", e.target.value)} error={fields.payment_terms ? t("required") : undefined} />
      <TextAreaField label={t("notes")} required rows={3} maxLength={4000} value={form.notes} onChange={(e) => set("notes", e.target.value)} error={fields.notes ? t("required") : undefined} />
      <MutationError error={send.lastError} inlineFields={["total_amount", "valid_until", "delivery_days", "payment_terms", "notes"]} />
      <div className="ce-row" style={{ gap: 8 }}>
        <Button type="submit" busy={send.isPending}>
          {t("sendQuote")}
        </Button>
        <Button variant="secondary" onClick={() => onDone("")}>
          {tc("cancel")}
        </Button>
      </div>
    </form>
  );
}

function Requests() {
  const t = useTranslations("supplierPortal");
  const locale = useLocale();
  const c = useContainer();
  const rfqs = useApiQuery([...KEY, "rfqs"], () => c.supplierPortal.rfqs());
  const [quoting, setQuoting] = useState<Rfq | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  return (
    <Card title={t("requests")}>
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <AsyncContent query={rfqs}>
        {(list) => (
          <DataTable
            caption={t("requests")}
            rows={list}
            rowKey={(r) => r.id}
            empty={t("noRequests")}
            columns={[
              { key: "ref", header: t("reference"), cell: (r) => <code>{r.reference}</code> },
              { key: "title", header: t("rfqTitle"), cell: (r) => (r.deliveryLocation ? `${r.title} · ${r.deliveryLocation}` : r.title) },
              { key: "deadline", header: t("deadline"), cell: (r) => formatDateTime(r.deadline, locale) },
              { key: "status", header: t("status"), cell: (r) => <Badge tone={statusTone(r.status)}>{t(`rfq_${r.status}`)}</Badge> },
              {
                key: "act",
                header: t("actions"),
                cell: (r) =>
                  canQuote(r) ? (
                    <Button size="small" onClick={() => setQuoting(r)} aria-label={t("answerFor", { reference: r.reference })}>
                      {t("quote")}
                    </Button>
                  ) : (
                    <span className="ce-small ce-muted">{t("closedOn", { date: formatDate(r.deadline, locale) })}</span>
                  ),
              },
            ]}
          />
        )}
      </AsyncContent>
      {quoting && (
        <QuoteForm
          key={quoting.id}
          rfq={quoting}
          onDone={(ref) => {
            setQuoting(null);
            if (ref) setNotice(t("quoteSent", { reference: quoting.reference }));
          }}
        />
      )}
    </Card>
  );
}

/** M11-02 — the supplier's own space: profile, catalogue and requests for quotation. */
export function SupplierPortal() {
  const t = useTranslations("supplierPortal");
  const c = useContainer();
  const w = useWorkspace();
  const profile = useApiQuery([...KEY, "profile"], () => c.supplierPortal.profile());
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <AsyncContent query={profile} orgId={w.orgId}>
        {(p) => (
          <div className="ce-stack">
            <Profile profile={p} />
            <Catalog />
            <Requests />
          </div>
        )}
      </AsyncContent>
    </>
  );
}
