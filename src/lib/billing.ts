/**
 * Polar billing helper (global SaaS).
 * Env:
 *   POLAR_ACCESS_TOKEN
 *   POLAR_ORGANIZATION_ID
 *   POLAR_PRODUCT_ID_GLOBAL ($5)
 *   POLAR_PRODUCT_ID_TR ($3/₺150)
 *   POLAR_WEBHOOK_SECRET
 *   NEXT_PUBLIC_POLAR_CHECKOUT_URL (fallback)
 *   NEXT_PUBLIC_POLAR_CHECKOUT_URL_TR (fallback)
 */

function env(name: string): string {
  return (process.env[name] || "").trim();
}

export function billingEnv() {
  const accessToken = env("POLAR_ACCESS_TOKEN");
  const organizationId = env("POLAR_ORGANIZATION_ID");
  const productIdGlobal = env("POLAR_PRODUCT_ID_GLOBAL");
  const productIdTr = env("POLAR_PRODUCT_ID_TR");
  const productIdNg = env("POLAR_PRODUCT_ID_NG");
  return { accessToken, organizationId, productIdGlobal, productIdTr, productIdNg };
}

export function billingConfigured(): boolean {
  const { accessToken, organizationId, productIdGlobal } = billingEnv();
  return Boolean(accessToken && organizationId && productIdGlobal);
}

/** API anahtarı çalışmazsa düğmeler doğrudan bu ödeme linkine gider. */
export const POLAR_DIRECT_URL =
  process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL ||
  "https://buy.polar.sh/polar_cl_Lb6C7NUnrIP1u43szym4EELlESEb0nReJcAeh3x3QmM";

/** Türkiye özel indirimli ödeme bağlantısı (fallback). */
export const POLAR_CHECKOUT_URL_TR =
  process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL_TR ||
  "https://buy.polar.sh/polar_cl_vJj2d3ZtZmHpQN03Iloc23jWTD6yDc5tIgPAr2xnXiN";

/** Nigeria özel indirimli ödeme bağlantısı (fallback). */
export const POLAR_CHECKOUT_URL_NG =
  process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL_NG ||
  "https://polar.sh/checkout/polar_c_MrztnbFEV6j01OiLoWPLN0ANSOnFwukkjmUWz0rhcPp";

/** Ülkeye göre product ID döner. */
export function getProductIdForCountry(country?: string): string | undefined {
  const { productIdGlobal, productIdTr, productIdNg } = billingEnv();
  if (country === "TR" && productIdTr) return productIdTr;
  if (country === "NG" && productIdNg) return productIdNg;
  return productIdGlobal || undefined;
}

/** Ülkeye göre ödeme bağlantısı döner (fallback URL). */
export function getCheckoutUrlForCountry(country?: string): string {
  if (country === "TR") return POLAR_CHECKOUT_URL_TR;
  if (country === "NG") return POLAR_CHECKOUT_URL_NG;
  return POLAR_DIRECT_URL;
}

export type SubscriptionInfo = {
  status: string;
  endsAt: string | null;
  renewsAt: string | null;
  portalUrl: string | null;
};

/** Abonelik detayını Polar'dan oku (iptal / portal bağlantısı için). */
export async function getSubscriptionInfo(subId: string): Promise<SubscriptionInfo> {
  const { accessToken } = billingEnv();
  if (!accessToken) throw new Error("billing-not-configured");

  const res = await fetch(`https://api.polar.sh/v1/subscriptions/${encodeURIComponent(subId)}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Polar subscription failed: ${res.status} ${text.slice(0, 200)}`);
  }

  const json = (await res.json()) as {
    status?: string;
    current_period_end?: number;
    current_period_start?: number;
    customer_portal_url?: string;
  };

  return {
    status: json?.status || "unknown",
    endsAt: json?.current_period_end ? new Date(json.current_period_end * 1000).toISOString() : null,
    renewsAt: json?.current_period_end ? new Date(json.current_period_end * 1000).toISOString() : null,
    portalUrl: json?.customer_portal_url ?? null,
  };
}

/** Aboneliği iptal et. Dönem sonuna kadar erişim sürer; webhook düşüşü yapar. */
export async function cancelPolarSubscription(subId: string): Promise<SubscriptionInfo | null> {
  const { accessToken } = billingEnv();
  if (!accessToken) throw new Error("billing-not-configured");

  const res = await fetch(`https://api.polar.sh/v1/subscriptions/${encodeURIComponent(subId)}/cancel`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 404) return null; // zaten iptal edilmiş
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Polar cancel failed: ${res.status} ${text.slice(0, 200)}`);
  }

  const json = (await res.json().catch(() => ({}))) as {
    status?: string;
    current_period_end?: number;
    customer_portal_url?: string;
  };

  return {
    status: json?.status || "cancelled",
    endsAt: json?.current_period_end ? new Date(json.current_period_end * 1000).toISOString() : null,
    renewsAt: null,
    portalUrl: json?.customer_portal_url ?? null,
  };
}

/** Polar Checkout Session oluştur (server-side). */
export async function createPolarCheckoutSession(opts: {
  email?: string;
  userId?: string;
  country?: string;
  successUrl?: string;
}): Promise<string> {
  const { accessToken, organizationId } = billingEnv();
  if (!accessToken || !organizationId) throw new Error("Billing not configured");

  const productId = getProductIdForCountry(opts.country);
  if (!productId) throw new Error("Billing not configured: no product for country");

  const res = await fetch("https://api.polar.sh/v1/checkout-sessions", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      product_id: productId,
      organization_id: organizationId,
      customer_email: opts.email,
      metadata: opts.userId ? { user_id: opts.userId } : undefined,
      success_url: opts.successUrl,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Polar checkout failed: ${res.status} ${text.slice(0, 300)}`);
  }

  const json = (await res.json()) as { url?: string };
  const url = json?.url;
  if (!url) throw new Error("Polar checkout URL missing");
  return url;
}