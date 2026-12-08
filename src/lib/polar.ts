/**
 * Polar abonelik plan yapılandırması
 * Ülkeye göre fiyat ve checkout bağlantısı
 */

export const POLAR_PLANS = {
  TR: {
    name: "TailorLedger Aylık (Türkiye)",
    price: 3,
    currency: "USD",
    productId: process.env.POLAR_PRODUCT_ID_TR || "",
    checkoutUrl: process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL_TR || "",
  },
  NG: {
    name: "Special plan for our Naija brothers",
    price: 2,
    currency: "USD",
    productId: process.env.POLAR_PRODUCT_ID_NG || "",
    checkoutUrl: process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL_NG || "",
  },
  GLOBAL: {
    name: "TailorLedger Monthly",
    price: 5,
    currency: "USD",
    productId: process.env.POLAR_PRODUCT_ID_GLOBAL || "",
    checkoutUrl: process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL || "",
  },
} as const;

export type PlanKey = keyof typeof POLAR_PLANS;

export function getPlanForCountry(country?: string): (typeof POLAR_PLANS)[PlanKey] {
  if (country === "TR") return POLAR_PLANS.TR;
  if (country === "NG") return POLAR_PLANS.NG;
  return POLAR_PLANS.GLOBAL;
}

export function isBillingConfigured(): boolean {
  return Boolean(
    process.env.POLAR_ACCESS_TOKEN &&
    process.env.POLAR_ORGANIZATION_ID &&
    (process.env.POLAR_PRODUCT_ID_GLOBAL || process.env.POLAR_PRODUCT_ID_TR || process.env.POLAR_PRODUCT_ID_NG)
  );
}
