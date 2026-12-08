import { NextResponse } from "next/server";
import { readSubscriptions, updateSubscription, recordPayment, type StoredSubscription } from "@/lib/subscription-store";

/**
 * Polar webhook: /api/billing/webhook
 * Polar dashboard'da webhook URL'i olarak bu route'u ekleyin.
 *
 * Polar olayları:
 *  - subscription.created / subscription.updated / subscription.resumed
 *    → plan="pro", status="active"
 *  - subscription.canceled
 *    → status="cancelled" (grace period: dönem sonuna kadar erişim)
 *  - subscription.expired
 *    → plan="free", status="expired"
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const eventType = body?.type || body?.event_type || "unknown";
    const data = body?.data || body;

    const subId = data?.subscription_id || data?.id;
    const customerId = data?.customer_id;
    const status = data?.status || data?.subscription_status;
    const endsAt = data?.current_period_end || data?.ends_at;
    const userEmail = data?.customer_email || data?.email;

    console.log("[polar webhook]", eventType, { subId, customerId, status, endsAt, userEmail });

    // Aboneliği bul: polarSubscriptionId ile veya email ile
    const allSubs = await readSubscriptions();
    let sub: StoredSubscription | null = null;

    if (subId) {
      sub = allSubs.find((s) => s.polarSubscriptionId === subId) ?? null;
    }
    if (!sub && customerId) {
      sub = allSubs.find((s) => s.polarCustomerId === customerId) ?? null;
    }
    if (!sub && userEmail) {
      sub = allSubs.find((s) => s.email === userEmail.toLowerCase()) ?? null;
    }

    if (!sub) {
      console.log("[polar webhook] no subscription found", { subId, customerId, userEmail });
      return NextResponse.json({ ok: true, event: eventType, skipped: "no-subscription" });
    }

    const updateData: Record<string, unknown> = {};
    if (subId) updateData.polarSubscriptionId = subId;
    if (customerId) updateData.polarCustomerId = customerId;
    if (endsAt) updateData.subscriptionEndsAt = new Date(endsAt).toISOString();

    switch (eventType) {
      case "subscription.created":
      case "subscription.updated":
      case "subscription.resumed":
      case "subscription.active":
        updateData.plan = "pro";
        updateData.status = status === "canceled" ? "cancelled" : "active";
        break;
      case "subscription.canceled":
        updateData.status = "cancelled";
        updateData.subscriptionEndsAt = endsAt ? new Date(endsAt).toISOString() : undefined;
        break;
      case "subscription.expired":
        updateData.plan = "free";
        updateData.status = "expired";
        break;
      default:
        break;
    }

    if (Object.keys(updateData).length > 0) {
      await updateSubscription(sub.userId, updateData as any);
    }

    // Ödeme kaydı (eğer ödeme related ise)
    if (eventType.includes("payment") || eventType.includes("invoice")) {
      await recordPayment({
        userId: sub.userId,
        amount: Number(data?.amount || 0),
        currency: data?.currency || "usd",
        status: eventType.includes("failed") ? "failed" : "paid",
        polarOrderId: data?.order_id || null,
      });
    }

    console.log("[polar webhook] synced for subscription", sub.userId, eventType);
    return NextResponse.json({ ok: true, event: eventType });
  } catch (e: any) {
    console.error("[polar webhook] error:", e?.message || e);
    return NextResponse.json({ ok: false, error: e?.message || String(e) }, { status: 500 });
  }
}
