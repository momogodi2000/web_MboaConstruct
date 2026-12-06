"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { fuelTotals, isOverdueOrder } from "@/domain/equipment/rules";
import { type Equipment } from "@/domain/equipment/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, DefinitionList, PageHeader, ProgressBar } from "@/presentation/design-system/components";
import { Dialog } from "@/presentation/design-system/dialog";
import { TextField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { formatDate, statusTone } from "@/presentation/format";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

const today = () => new Date().toISOString().slice(0, 10);
const xaf = (amount: string, locale: string) => `${Number(amount).toLocaleString(locale === "fr" ? "fr-FR" : "en-GB", { maximumFractionDigits: 2 })} XAF`;

function EquipmentDetail({ item }: { item: Equipment }) {
  const t = useTranslations("operations.equipment");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const key = ["operations", w.orgId, "equipment", item.id];
  const utilization = useApiQuery([...key, "utilization"], () => c.equipment.utilization(w.orgId, item.id));
  const fuel = useApiQuery([...key, "fuel"], () => c.equipment.fuelLogs(w.orgId, item.id));
  const orders = useApiQuery([...key, "orders"], () => c.equipment.workOrders(w.orgId, item.id));
  return (
    <div className="ce-stack">
      <DefinitionList
        items={[
          [t("assetCode"), item.assetCode || "—"],
          [t("category"), t(`category_${item.category}`)],
          [t("ownership"), item.isRented ? t("rented", { rate: xaf(item.dailyRentalRate, locale), supplier: item.supplierName || "—" }) : t("owned")],
          [t("acquired"), item.acquisitionDate ? `${formatDate(item.acquisitionDate, locale)} · ${xaf(item.acquisitionCost, locale)}` : "—"],
          [t("depreciation"), xaf(item.annualDepreciation, locale)],
          [t("bookValue"), xaf(item.netBookValue, locale)],
        ]}
      />
      <h3 style={{ margin: 0 }}>{t("utilization")}</h3>
      <AsyncContent query={utilization} orgId={w.orgId}>
        {(u) => (
          <>
            <ProgressBar value={u.percent} label={t("utilizationLabel", { percent: u.percent, assigned: u.assignedDays, window: u.windowDays })} />
            <p className="ce-small" style={{ margin: 0 }}>
              {t("utilizationText", { percent: u.percent, assigned: u.assignedDays, window: u.windowDays })}
              {item.isRented && ` ${t("rentalCost", { cost: xaf(u.rentalCost, locale) })}`}
            </p>
          </>
        )}
      </AsyncContent>
      <h3 style={{ margin: 0 }}>{t("fuel")}</h3>
      <AsyncContent query={fuel} orgId={w.orgId}>
        {(logs) => {
          const totals = fuelTotals(logs);
          return (
            <>
              <DataTable
                caption={t("fuelCaption")}
                rows={logs}
                rowKey={(l) => l.id}
                empty={t("noFuel")}
                columns={[
                  { key: "date", header: t("date"), cell: (l) => formatDate(l.date, locale) },
                  { key: "liters", header: t("liters"), cell: (l) => l.liters },
                  { key: "cost", header: t("cost"), cell: (l) => xaf(l.cost, locale) },
                  { key: "meter", header: t("meter"), cell: (l) => (l.meterReading == null ? "—" : String(l.meterReading)) },
                  { key: "by", header: t("recordedBy"), cell: (l) => l.recordedByName || "—" },
                ]}
              />
              {logs.length > 0 && <p className="ce-small">{t("fuelTotals", { liters: totals.liters, cost: xaf(totals.cost, locale) })}</p>}
            </>
          );
        }}
      </AsyncContent>
      <h3 style={{ margin: 0 }}>{t("orders")}</h3>
      <AsyncContent query={orders} orgId={w.orgId}>
        {(list) => (
          <DataTable
            caption={t("ordersCaption")}
            rows={list}
            rowKey={(o) => o.id}
            empty={t("noOrders")}
            columns={[
              { key: "number", header: t("number"), cell: (o) => <code>{o.number}</code> },
              { key: "title", header: t("orderTitle"), cell: (o) => `${o.title} · ${t(`kind_${o.kind}`)}` },
              {
                key: "due",
                header: t("due"),
                cell: (o) => (isOverdueOrder(o, today()) ? <Badge tone="danger">{t("overdue", { date: formatDate(o.dueDate, locale) })}</Badge> : formatDate(o.dueDate, locale)),
              },
              { key: "status", header: t("status"), cell: (o) => <Badge tone={statusTone(o.status)}>{t(`order_${o.status}`)}</Badge> },
            ]}
          />
        )}
      </AsyncContent>
    </div>
  );
}

/**
 * M15 Equipment on the web (read): register, utilisation, fuel and maintenance work orders.
 * M3-14 is `read` on the web, so every change is made in the desktop application.
 */
export function EquipmentRegister() {
  const t = useTranslations("operations.equipment");
  const tc = useTranslations("common");
  const c = useContainer();
  const w = useWorkspace();
  const [search, setSearch] = useState("");
  const paged = usePaged(["operations", w.orgId, "equipment", search], (p) => c.equipment.list(w.orgId, p, search));
  const [open, setOpen] = useState<Equipment | null>(null);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Alert tone="info">{t("desktopForChanges")}</Alert>
      <Card title={t("register")}>
        <TextField label={t("search")} type="search" value={search} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth: 320 }} />
        <PagedTable
          caption={t("register")}
          paged={paged}
          orgId={w.orgId}
          rowKey={(e) => e.id}
          empty={t("none")}
          columns={[
            { key: "name", header: t("name"), cell: (e) => e.name },
            { key: "code", header: t("assetCode"), cell: (e) => <code>{e.assetCode || "—"}</code> },
            { key: "category", header: t("category"), cell: (e) => t(`category_${e.category}`) },
            { key: "status", header: t("status"), cell: (e) => <Badge tone={statusTone(e.status)}>{t(`status_${e.status}`)}</Badge> },
            { key: "ownership", header: t("ownership"), cell: (e) => (e.isRented ? t("rentedShort") : t("owned")) },
            {
              key: "open",
              header: t("actions"),
              cell: (e) => (
                <Button size="small" variant="secondary" onClick={() => setOpen(e)} aria-label={t("openFor", { name: e.name })}>
                  {t("details")}
                </Button>
              ),
            },
          ]}
        />
      </Card>
      <Dialog
        open={!!open}
        title={open?.name ?? ""}
        onClose={() => setOpen(null)}
        actions={
          <Button variant="secondary" onClick={() => setOpen(null)}>
            {tc("close")}
          </Button>
        }
      >
        {open && <EquipmentDetail item={open} />}
      </Dialog>
    </>
  );
}
