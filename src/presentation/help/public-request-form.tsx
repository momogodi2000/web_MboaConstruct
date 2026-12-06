"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { type PublicRequest, type PublicRequestKind } from "@/domain/support/types";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { Alert, Button } from "@/presentation/design-system/components";
import { CheckboxField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { useApiMutation } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";

const empty = (kind: PublicRequestKind): PublicRequest => ({ kind, name: "", email: "", phone: "", company: "", country: "", message: "", preferredDate: "", consent: false, website: "" });

/**
 * Contact, sales, demo and vulnerability reports from the public site (support_services.md §5).
 * The hidden "website" field is a honeypot; the API also rate-limits these requests. The form
 * never asks for passwords, codes or payment details.
 */
export function PublicRequestForm({ kinds }: { kinds: readonly PublicRequestKind[] }) {
  const t = useTranslations("help.form");
  const c = useContainer();
  const [form, setForm] = useState<PublicRequest>(empty(kinds[0] ?? "CONTACT"));
  const [sent, setSent] = useState<{ reference: string | null } | null>(null);
  const submit = useApiMutation(() => c.helpCenter.submit(form), [], (r) => {
    setSent(r);
    setForm(empty(form.kind));
  });
  const fields = useFieldErrors(submit.lastError);
  const set = <K extends keyof PublicRequest>(k: K, v: PublicRequest[K]) => setForm({ ...form, [k]: v });
  const business = form.kind === "SALES" || form.kind === "DEMO";
  return (
    <form
      className="ce-form"
      noValidate
      aria-label={t(`title.${form.kind}`)}
      onSubmit={(e) => {
        e.preventDefault();
        setSent(null);
        submit.mutate(undefined);
      }}
    >
      {kinds.length > 1 && (
        <fieldset className="ce-field">
          <legend>{t("kind")}</legend>
          <div className="ce-row" style={{ flexWrap: "wrap" }}>
            {kinds.map((k) => (
              <label key={k} className="ce-checkbox">
                <input type="radio" name="kind" value={k} checked={form.kind === k} onChange={() => set("kind", k)} />
                <span>{t(`kinds.${k}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <TextField label={t("name")} autoComplete="name" value={form.name} onChange={(e) => set("name", e.target.value)} error={fields.name} required />
      <TextField label={t("email")} type="email" autoComplete="email" value={form.email} onChange={(e) => set("email", e.target.value)} error={fields.email} required />
      <TextField label={t("phone")} type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
      {(business || form.kind === "CONTACT") && (
        <TextField label={business ? t("company") : t("companyOptional")} autoComplete="organization" value={form.company} onChange={(e) => set("company", e.target.value)} error={fields.company} required={business} />
      )}
      <TextField label={t("country")} autoComplete="country-name" value={form.country} onChange={(e) => set("country", e.target.value)} />
      {form.kind === "DEMO" && <TextField label={t("preferredDate")} type="date" value={form.preferredDate} onChange={(e) => set("preferredDate", e.target.value)} error={fields.preferredDate} />}
      <TextAreaField label={t(`message.${form.kind}`)} rows={6} value={form.message} onChange={(e) => set("message", e.target.value)} error={fields.message} hint={t("noSecrets")} required />
      {/* Honeypot: hidden from people and assistive technology; bots fill it in. */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label htmlFor="ce-website">Website</label>
        <input id="ce-website" name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set("website", e.target.value)} />
      </div>
      <CheckboxField label={t("consent")} checked={form.consent} onChange={(e) => set("consent", e.target.checked)} error={fields.consent} />
      <MutationError error={submit.lastError} inlineFields={["name", "email", "company", "preferredDate", "message", "consent"]} />
      {sent && (
        <Alert tone="success" role="status">
          {sent.reference ? t("sent", { reference: sent.reference }) : t("sentNoReference")}
        </Alert>
      )}
      <Button type="submit" busy={submit.isPending}>
        {t(`submit.${form.kind}`)}
      </Button>
    </form>
  );
}
