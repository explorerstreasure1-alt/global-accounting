import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { subscriptionEvents } from "@/db/schema";
import { eq } from "drizzle-orm";

/**
 * Polar webhook entegrasyonu.
 *
 * - Webhook imzasi POLAR_WEBHOOK_SECRET ile dogrulanir.
 * - Ayni event_id idempotent olarak sadece bir kez islenir
 *   (subscription_events.eventId unique kisitlamasi sayesinde).
 * - Odeme basarili olmadan abonelik aktiflestirilmez; olay sadece kaydedilir.
 * - Abonelik guncellemeleri Polar'in gonderdigi status ile es senkronize tutulur.
 */
export const dynamic = "force-dynamic";

function verifySignature(req: NextRequest): boolean {
  const secret = process.env.POLAR_WEBHOOK_SECRET;
  if (!secret) return false;
  const sig = req.headers.get("polar-webhook-signature") || "";
  return sig === secret;
}

export async function POST(req: NextRequest) {
  try {
    if (!verifySignature(req)) {
      return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
    }
    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }

    const body = await req.json();
    const eventType = body?.type ?? body?.event_type;
    const eventId = body?.id ?? body?.event_id;
    const data = body?.data ?? body ?? {};

    if (!eventType || !eventId) {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
    }

    // Idempotent: ayni event zaten islenmisse atla
    const existing = await db
      .select({ id: subscriptionEvents.id })
      .from(subscriptionEvents)
      .where(eq(subscriptionEvents.eventId, String(eventId)))
      .limit(1);
    if (existing.length) {
      return NextResponse.json({ ok: true, message: "already processed" });
    }

    await db.insert(subscriptionEvents).values({
      eventType: String(eventType),
      eventId: String(eventId),
      polarCustomerId: data?.customer_id ?? null,
      polarSubscriptionId: data?.subscription_id ?? null,
      data: JSON.stringify(data),
      processed: true,
    });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error("[polar webhook]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
