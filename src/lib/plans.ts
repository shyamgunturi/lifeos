/** Plan limits shown in the app. The database (supabase/plans.sql) enforces the same numbers. */
export const PLAN_LIMITS = {
  free: { docs: 10, fileMb: 5, novaPerDay: 30 },
  pro: { docs: 500, fileMb: 5, novaPerDay: 300 },
} as const;

/** Pro prices by country, set for local purchasing power. Everywhere else uses the default. */
type Price = { monthly: string; yearly: string; currency: string };
const PRICES: Record<string, Price> = {
  GB: { monthly: "£2.99", yearly: "£24.99", currency: "GBP" },
  IN: { monthly: "₹99", yearly: "₹799", currency: "INR" },
  US: { monthly: "$3.49", yearly: "$29.99", currency: "USD" },
  CA: { monthly: "CA$4.49", yearly: "CA$39.99", currency: "CAD" },
  AU: { monthly: "A$4.99", yearly: "A$44.99", currency: "AUD" },
  AE: { monthly: "AED 12.99", yearly: "AED 109", currency: "AED" },
  PK: { monthly: "Rs 299", yearly: "Rs 2,499", currency: "PKR" },
  BD: { monthly: "৳199", yearly: "৳1,699", currency: "BDT" },
  NG: { monthly: "₦1,500", yearly: "₦12,500", currency: "NGN" },
  BR: { monthly: "R$9.90", yearly: "R$84.90", currency: "BRL" },
};
const EURO = new Set(["AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK"]);
const DEFAULT: Price = { monthly: "$2.99", yearly: "$24.99", currency: "USD" };

export function priceFor(country: string | null | undefined): Price {
  const c = (country ?? "").toUpperCase();
  if (PRICES[c]) return PRICES[c];
  if (EURO.has(c)) return { monthly: "€3.49", yearly: "€29.99", currency: "EUR" };
  return DEFAULT;
}

export const COUNTRY_NAMES: Record<string, string> = {
  GB: "the UK", IN: "India", US: "the US", CA: "Canada", AU: "Australia", AE: "the UAE", PK: "Pakistan",
  BD: "Bangladesh", NG: "Nigeria", BR: "Brazil",
};
