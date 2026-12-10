/**
 * The organisation's money format (Ibrahim, 10 Dec 2026, alongside the time
 * zone in Settings > Organisation). Shared by client and server code, so it
 * holds no server-only import.
 *
 * Defaults to INR everywhere a currency isn't passed, so nothing already on
 * screen changes until a tenant picks something else.
 */

export const SUPPORTED_CURRENCIES = [
  { code: "INR", label: "Indian Rupee (₹)", locale: "en-IN" },
  { code: "USD", label: "US Dollar ($)", locale: "en-US" },
  { code: "GBP", label: "British Pound (£)", locale: "en-GB" },
  { code: "EUR", label: "Euro (€)", locale: "en-IE" },
  { code: "AED", label: "UAE Dirham (AED)", locale: "en-AE" },
  { code: "SAR", label: "Saudi Riyal (SAR)", locale: "en-SA" },
  { code: "QAR", label: "Qatari Riyal (QAR)", locale: "en-QA" },
  { code: "KWD", label: "Kuwaiti Dinar (KWD)", locale: "en-KW" },
  { code: "OMR", label: "Omani Rial (OMR)", locale: "en-OM" },
  { code: "BHD", label: "Bahraini Dinar (BHD)", locale: "en-BH" },
] as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number]["code"];

export const DEFAULT_CURRENCY: CurrencyCode = "INR";

const LOCALE: Record<string, string> = Object.fromEntries(SUPPORTED_CURRENCIES.map((c) => [c.code, c.locale]));

export function isSupportedCurrency(code: string): code is CurrencyCode {
  return code in LOCALE;
}

export function formatMoney(amount: number, currencyCode: string = DEFAULT_CURRENCY): string {
  const code = isSupportedCurrency(currencyCode) ? currencyCode : DEFAULT_CURRENCY;
  return new Intl.NumberFormat(LOCALE[code], { style: "currency", currency: code, maximumFractionDigits: 2 }).format(amount);
}
