/**
 * Money as the API sends it: a decimal string and a currency code (never a float).
 * Formatting keeps the decimal string exact by splitting integer and fraction parts.
 */
export interface Money {
  readonly amount: string;
  readonly currency: string;
}

const ZERO_DECIMAL = new Set(["XAF", "XOF"]);

export function formatMoney(m: Money, locale: string): string {
  const [rawInt = "0", rawFrac = ""] = m.amount.trim().split(".");
  const negative = rawInt.startsWith("-");
  const intDigits = rawInt.replace("-", "").replace(/^0+(?=\d)/, "") || "0";
  const sep = locale.startsWith("fr") ? " " : ",";
  const grouped = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const fracDigits = ZERO_DECIMAL.has(m.currency.toUpperCase()) ? "" : rawFrac.padEnd(2, "0").slice(0, 2);
  const decimal = locale.startsWith("fr") ? "," : ".";
  const number = fracDigits ? `${grouped}${decimal}${fracDigits}` : grouped;
  return `${negative ? "-" : ""}${number} ${m.currency.toUpperCase()}`;
}

/** Compare two decimal strings without floating point. */
export function compareDecimal(a: string, b: string): number {
  const norm = (s: string) => {
    const neg = s.trim().startsWith("-");
    const [i = "0", f = ""] = s.trim().replace("-", "").split(".");
    return { neg, i: i.replace(/^0+(?=\d)/, ""), f };
  };
  const x = norm(a);
  const y = norm(b);
  if (x.neg !== y.neg) return x.neg ? -1 : 1;
  const sign = x.neg ? -1 : 1;
  if (x.i.length !== y.i.length) return (x.i.length > y.i.length ? 1 : -1) * sign;
  if (x.i !== y.i) return (x.i > y.i ? 1 : -1) * sign;
  const len = Math.max(x.f.length, y.f.length);
  const fx = x.f.padEnd(len, "0");
  const fy = y.f.padEnd(len, "0");
  if (fx === fy) return 0;
  return (fx > fy ? 1 : -1) * sign;
}
