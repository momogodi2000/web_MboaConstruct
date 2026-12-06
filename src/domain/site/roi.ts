/**
 * Return-on-investment worksheet for the comparison page. Every input is the visitor's own
 * estimate; nothing here is a statistic about ConstructEase customers. The result is a plain
 * restatement of those inputs: hours saved per month valued at the visitor's hourly cost,
 * minus the subscription price they entered.
 */
export interface RoiInputs {
  /** People who would use the software. */
  readonly users: number;
  /** Hours each person spends per week on tasks they expect to save (reporting, re-typing...). */
  readonly hoursSavedPerWeek: number;
  /** Loaded hourly cost of one person, in the visitor's currency. */
  readonly hourlyCost: number;
  /** Monthly subscription price the visitor is considering (from the pricing page). */
  readonly monthlyPrice: number;
}

export interface RoiResult {
  readonly hoursPerMonth: number;
  readonly valuePerMonth: number;
  readonly netPerMonth: number;
  /** null when the price is 0 (a ratio would be meaningless). */
  readonly ratio: number | null;
}

/** Weeks per month used for the conversion (52 / 12). */
export const WEEKS_PER_MONTH = 52 / 12;

const clean = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export function computeRoi(i: RoiInputs): RoiResult {
  const hoursPerMonth = clean(i.users) * clean(i.hoursSavedPerWeek) * WEEKS_PER_MONTH;
  const valuePerMonth = hoursPerMonth * clean(i.hourlyCost);
  const price = clean(i.monthlyPrice);
  return {
    hoursPerMonth: Math.round(hoursPerMonth * 10) / 10,
    valuePerMonth: Math.round(valuePerMonth),
    netPerMonth: Math.round(valuePerMonth - price),
    ratio: price > 0 ? Math.round((valuePerMonth / price) * 100) / 100 : null,
  };
}
