import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users, subscriptions, subscriptionEvents } from "@/db/schema";
import { eq } from "drizzle-orm";
import { createHmac, timingSafeEqual } from "crypto";

/**
 * Polar Webhook (ikinci uç nokta) — /api/billing/polar-webhook
 * /api/billing/webhook ile aynı güvenlik standartlarında:
 *  - HMAC SHA256 imza doğrulama
 *  - Idempotent olay işleme (subscription_events)
 *  - metadata.user_id üzerinden kullanıcı eşleme (e-posta değil)
 *  - Ödeme onaylanmadan aktifleşmeme, iptal sonrası dönem sonu erişim
 */
export const dynamic = "force-dynamic";

function verifySignature(secret: string, payload: string, signature: string): boolean {
  try {
    const expected = createHmac("sha256", secret).update(payload).digest("hex");
    if (!signature || !expected) return false;
    const sigBuf = Buffer.from(signature, "hex");
    const expBuf = Buffer.from(expected, "hex");
    if (sigBuf.length !== expBuf.length) return false;
    return timingSafeEqual(sigBuf, expBuf);
  } catch {
    return false;
  }
}

async function isEventProcessed(eventId: string): Promise<boolean> {
  if (!db) return false;
  const row = await db
    .select({ id: subscriptionEvents.id })
    .from(subscriptionEvents)
    .where(eq(subscriptionEvents.eventId, eventId))
    .limit(1);
  return row.length > 0;
}

async function markEventProcessed(
  eventId: string,
  userId: string | null,
  eventType: string,
  polarSubscriptionId: string | null,
  polarCustomerId: string | null,
  data: string,
): Promise<void> {
  if (!db) return;
  await db.insert(subscriptionEvents).values({
    id: crypto.randomUUID(),
    userId: userId ?? null,
    eventType,
    eventId,
    polarSubscriptionId,
    polarCustomerId,
    data,
    processed: true,
  });
}

async function updateUserSubscription(
  userId: string,
  patch: {
    plan?: string;
    status?: string;
    polarCustomerId?: string | null;
    polarSubscriptionId?: string | null;
    polarOrderId?: string | null;
    subscriptionEndsAt?: string | null;
  },
): Promise<void> {
  if (!db) return;
  await db
    .update(users)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(users.id, userId));

  const existing = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .limit(1);
  if (existing.length) {
    await db
      .update(subscriptions)
      .set({
        ...patch,
        plan: (patch.plan ?? "free") as any,
        status: (patch.status ?? "active") as any,
        polarSubscriptionId: patch.polarSubscriptionId ?? null,
        subscriptionEndsAt: patch.subscriptionEndsAt ? new Date(patch.subscriptionEndsAt) : null,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.id, existing[0].id));
  } else {
    await db.insert(subscriptions).values({
      id: crypto.randomUUID(),
      userId,
      businessId: null,
      plan: (patch.plan ?? "free") as any,
      status: (patch.status ?? "active") as any,
      polarCustomerId: patch.polarCustomerId ?? null,
      polarSubscriptionId: patch.polarSubscriptionId ?? null,
      polarOrderId: patch.polarOrderId ?? null,
      subscriptionEndsAt: patch.subscriptionEndsAt ? new Date(patch.subscriptionEndsAt) : null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }
}

export async function POST(req: NextRequest) {
  const secret = process.env.POLAR_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "webhook-secret-missing" }, { status: 500 });
  }

  const payload = await req.text();
  const signature =
    req.headers.get("polar-webhook-signature") ||
    req.headers.get("polar-signature") ||
    "";

  if (!verifySignature(secret, payload, signature)) {
    return NextResponse.json({ error: "invalid-signature" }, { status: 401 });
  }

  let body: any;
  try {
    body = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: "invalid-json" }, { status: 400 });
  }

  const eventType = body?.type || body?.event_type || "unknown";
  const data = body?.data || body;
  const eventId = body?.id || body?.event_id || `${eventType}:${Date.now()}`;

  if (await isEventProcessed(eventId)) {
    return NextResponse.json({ ok: true, skipped: "already-processed" });
  }

  const polarSubscriptionId = data?.subscription_id || data?.id || null;
  const polarCustomerId = data?.customer_id || null;
  const status = data?.status || data?.subscription_status || null;
  const endsAt = data?.current_period_end || data?.ends_at || null;
  const metadataUserId = data?.metadata?.user_id || null;

  let userId: string | null = null;
  if (metadataUserId) {
    userId = String(metadataUserId);
  } else if (polarCustomerId && db) {
    const subRow = await db
      .select({ userId: subscriptions.userId })
      .from(subscriptions)
      .where(eq(subscriptions.polarCustomerId, polarCustomerId))
      .limit(1);
    if (subRow.length) userId = subRow[0].userId;
  }

  if (!userId) {
    await markEventProcessed(
      eventId,
      null,
      eventType,
      polarSubscriptionId,
      polarCustomerId,
      JSON.stringify(data),
    );
    return NextResponse.json({ ok: true, skipped: "no-user-match" });
  }

  const subscriptionEndsAt = endsAt ? new Date(endsAt).toISOString() : null;

  switch (eventType) {
    case "subscription.created":
    case "subscription.resumed":
    case "subscription.active":
      if (status === "active" || status === "trialing") {
        await updateUserSubscription(userId, {
          plan: "pro",
          status: "active",
          polarCustomerId,
          polarSubscriptionId,
          subscriptionEndsAt,
        });
      }
      break;
    case "subscription.updated":
      if (status === "active" || status === "trialing") {
        await updateUserSubscription(userId, {
          plan: "pro",
          status: "active",
          polarCustomerId,
          polarSubscriptionId,
          subscriptionEndsAt,
        });
      } else if (status === "canceled" || status === "past_due") {
        await updateUserSubscription(userId, {
          status,
          polarCustomerId,
          polarSubscriptionId,
          subscriptionEndsAt,
        });
      }
      break;
    case "subscription.canceled":
      await updateUserSubscription(userId, {
        status: "canceled",
        polarCustomerId,
        polarSubscriptionId,
        subscriptionEndsAt,
      });
      break;
    case "subscription.expired":
    case "subscription.revoked":
      await updateUserSubscription(userId, {
        plan: "free",
        status: "expired",
        polarCustomerId,
        polarSubscriptionId,
        subscriptionEndsAt,
      });
      break;
    case "subscription.payment.successful":
    case "payment.successful":
      await updateUserSubscription(userId, {
        plan: "pro",
        status: "active",
        polarCustomerId,
        polarSubscriptionId,
        subscriptionEndsAt,
      });
      break;
    case "subscription.payment.failed":
    case "payment.failed":
      await updateUserSubscription(userId, {
        status: "past_due",
        polarCustomerId,
        polarSubscriptionId,
        subscriptionEndsAt,
      });
      break;
    default:
      break;
  }

  await markEventProcessed(
    eventId,
    userId,
    eventType,
    polarSubscriptionId,
    polarCustomerId,
    JSON.stringify(data),
  );

  return NextResponse.json({ ok: true, event: eventType, userId });
}
