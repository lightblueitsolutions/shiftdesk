import { DEFAULT_CURRENCY, formatMoney } from "@/lib/currency";

/** Kept as "rupees" for every existing call site; pass the entity's currency to format in it instead of INR. */
export const rupees = (v: number, currencyCode: string = DEFAULT_CURRENCY) => formatMoney(v, currencyCode);

export const hours = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;

export function monthLabel(month: string) {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}
