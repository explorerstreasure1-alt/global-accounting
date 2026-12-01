import { createServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Polar webhook: /api/billing/polar-webhook
 * Dashboard → Settings → Webhooks → signing secret → POLAR_WEBHOOK_SECRET
 *
 * Olaylar:
 *  - subscription.created / subscription.active / subscription.updated
 *    → plan="pro", status="active", subscription_ends_at = current_period_end
 *    Kullanıcı ödemeye devam ettiği sürece uygulama kilitlenmez.
 *  - subscription.cancelled
 *    → status="cancelled", plan="pro" korunur (grace period: dönem sonuna kadar erişim)
 *  - subscription.expired / subscription.revoked
 *    → plan="free", status="expired" (ödeme bitti, erişim kapatılır)
 */

async function verifySignature(raw: string, sig: string | null): Promise<boolean> {
  const secret = (process.env.POLAR_WEBHOOK_SECRET || "").trim();
  if (!secret) return true; // secret yoksa kabul et (logla) — kurulum aşaması
  if (!sig) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );

  let bytes: Uint8Array;
  try {
    const cift = sig.match(/.{2}/g);
    if (!cift) return false;
    bytes = Uint8Array.from(cift.map((b) => parseInt(b, 16)));
    if (bytes.some((n) => Number.isNaN(n))) return false;
  } catch {
    return false;
  }

  return crypto.subtle.verify(
    "HMAC",
    key,
    bytes.buffer as ArrayBuffer,
    new TextEncoder().encode(raw),
  );
}

type PolarEvent = {
  type: string;
  data?: {
    id?: string;
    customer_id?: string;
    status?: string;
    current_period_start?: number;
    current_period_end?: number;
    cancel_at_period_end?: boolean;
    metadata?: { user_id?: string };
  };
};

export async function POST(req: Request) {
  const raw = await req.text().catch(() => "");
  const sig = req.headers.get("polar-signature") || req.headers.get("x-signature");

  if (!(await verifySignature(raw, sig))) {
    console.error("[polar webhook] bad signature");
    return Response.json({ ok: false }, { status: 401 });
  }

  let ev: PolarEvent = { type: "unknown" };
  try {
    ev = JSON.parse(raw || "{}") as PolarEvent;
  } catch {
    /* ignore */
  }

  const name = ev?.type || "unknown";
  console.log("[polar webhook]", name);

  const subId = ev?.data?.id ? String(ev.data.id) : null;
  const custId = ev?.data?.customer_id ? String(ev.data.customer_id) : null;
  const polarStatus = ev?.data?.status || null;
  const endsAt = ev?.data?.current_period_end
    ? new Date(ev.data.current_period_end * 1000).toISOString()
    : null;
  const userId = ev?.data?.metadata?.user_id || null;

  async function ownerIdFor(): Promise<string | null> {
    if (userId) return userId;

    // Metadata yoksa: polar_customer_id ile businesses tablosından bul
    if (custId && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const supa = await createServiceClient();
        const { data } = await supa
          .from("businesses")
          .select("owner_id")
          .eq("polar_customer_id", custId)
          .single();
        if (data?.owner_id) return data.owner_id;
      } catch {
        /* ignore */
      }
    }
    return null;
  }

  const ownerId = await ownerIdFor();

  if (ownerId && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const supa = await createServiceClient();

      const activeEvents = [
        "subscription.created",
        "subscription.active",
        "subscription.updated",
        "subscription.resumed",
        "order.paid",
      ];

      if (activeEvents.includes(name)) {
        // Abonelik aktif/yeni → pro aç, bitiş tarihini kaydet.
        // Polar "updated" olayını her değişiklikte gönderir; ends_at her seferinde güncellenir.
        const expired = polarStatus === "expired" || polarStatus === "revoked";
        const cancelled = polarStatus === "cancelled";

        await supa
          .from("businesses")
          .update({
            plan: expired ? "free" : "pro",
            status: expired ? "expired" : cancelled ? "cancelled" : "active",
            polar_customer_id: custId,
            polar_subscription_id: subId,
            polar_order_id: ev?.data?.metadata?.order_id || null,
            subscription_ends_at: endsAt,
          })
          .eq("owner_id", ownerId);

        console.log("[polar webhook] subscription synced for", ownerId, polarStatus || name, "ends_at:", endsAt);
      } else if (name === "subscription.cancelled") {
        // İptal edildi ama ödeme yapılan dönem sonuna kadar erişim sürer (grace period).
        // plan="pro" kalır, yalnızca status="cancelled" yapılır; webhook expired gelince free'ye düşer.
        await supa
          .from("businesses")
          .update({ status: "cancelled", subscription_ends_at: endsAt })
          .eq("owner_id", ownerId);
        console.log("[polar webhook] subscription cancelled (grace period) for", ownerId, "ends_at:", endsAt);
      } else if (name === "subscription.expired" || name === "subscription.revoked") {
        // Dönem bendi + ödeme yapılmadı → free'ye düş, erişim kısıtlanır.
        await supa
          .from("businesses")
          .update({ plan: "free", status: "expired" })
          .eq("owner_id", ownerId);
        console.log("[polar webhook] downgraded to free for", ownerId);
      }
    } catch (e) {
      console.error("[polar webhook] db error:", (e as Error)?.message);
    }
  } else {
    console.log("[polar webhook] no owner match", { name, subId, custId, userId });
  }

  return Response.json({ ok: true, event: name });
}