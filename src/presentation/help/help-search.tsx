import { getLocale, getTranslations } from "next-intl/server";

/** Knowledge-base search: a plain GET form, so it works before (and without) JavaScript. */
export async function HelpSearch({ value = "", category = "" }: { value?: string; category?: string }) {
  const t = await getTranslations("help.search");
  const locale = await getLocale();
  return (
    <form role="search" action={`/${locale}/help/articles`} method="get" className="ce-row" style={{ alignItems: "flex-end", flexWrap: "wrap" }}>
      <div className="ce-field" style={{ flex: "1 1 260px", marginBottom: 0 }}>
        <label htmlFor="help-search">{t("label")}</label>
        <input id="help-search" name="search" type="search" className="ce-input" defaultValue={value} placeholder={t("placeholder")} />
      </div>
      {category && <input type="hidden" name="category" value={category} />}
      <button type="submit" className="ce-button">
        {t("submit")}
      </button>
    </form>
  );
}
