import { type EquipmentCategory, type FuelLog, type WorkOrder } from "./types";

export const CATEGORIES: readonly EquipmentCategory[] = ["earthmoving", "lifting", "concrete", "power", "vehicle", "compaction", "tool", "other"];

export const isOpenOrder = (w: WorkOrder) => w.status === "OPEN" || w.status === "IN_PROGRESS";
export const isOverdueOrder = (w: WorkOrder, today: string) => isOpenOrder(w) && !!w.dueDate && w.dueDate < today;

/** Sum of decimal strings, in cents, back to a decimal string (no floating point). */
export function sumDecimals(values: readonly string[]): string {
  const cents = values.reduce((acc, v) => {
    const [i = "0", f = ""] = (v || "0").split(".");
    return acc + BigInt(i) * 100n + BigInt((f + "00").slice(0, 2));
  }, 0n);
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

/** Fuel totals of the logs shown (litres and cost), summed without floating point. */
export const fuelTotals = (logs: readonly FuelLog[]) => ({ liters: sumDecimals(logs.map((l) => l.liters)), cost: sumDecimals(logs.map((l) => l.cost)) });
