import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "@/lib/auth";
import { db } from "@/db";
import { users, subscriptions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { cancelPolarSubscription } from "@/lib/billing";

/**
 * Abonelik iptali.
 * 1. Oturum kontrolü (sunucu tarafı yetki doğrulama).
 * 2. Polar API'ya abonelik iptal isteği (dönem sonuna kadar erişim korunur).
 * 3. Kullanıcının planı 'free' yapılmaz; status 'canceled' yapılır, subscriptionEndsAt korunur.
 * 4. Frontend'de ücretli erişim verilmez; sunucu tarafı yetki doğrulama zorunludur.
 */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    if (!userId) {
      return NextResponse.json({ error: "user-id-required" }, { status: 400 });
    }

    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }

    const user = await db
      .select({ id: users.id, plan: users.plan })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user[0]) {
      return NextResponse.json({ error: "user-not-found" }, { status: 404 });
    }

    // Polar subscription ID'sini subscriptions tablosundan al
    const subRow = await db
      .select({ polarSubscriptionId: subscriptions.polarSubscriptionId, subscriptionEndsAt: subscriptions.subscriptionEndsAt })
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);

    const polarSubId = subRow[0]?.polarSubscriptionId ?? null;

    // Polar API'ya iptal isteği (dönem sonuna kadar erişim sürer)
    if (polarSubId) {
      try {
        await cancelPolarSubscription(polarSubId);
      } catch (e: any) {
        // Polar zaten iptal edilmişse 404 döner, hata değil
        if (e?.message?.includes("404")) {
          // zaten iptal edilmiş
        } else {
          console.error("[billing cancel polar]", e?.message || e);
        }
      }
    }

    // Lokal kaydı güncelle: plan pro olarak kalır ama status canceled, erişim dönem sonuna kadar
    await db
      .update(users)
      .set({
        subscription_status: "canceled",
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));

    if (subRow[0]) {
      await db
        .update(subscriptions)
        .set({
          status: "canceled",
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.userId, userId));
    }

    return NextResponse.json({ ok: true, canceled: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "cancel-failed" }, { status: 500 });
  }
}
