import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

/**
 * Kullanıcının abonelik durumunu doğrudan veritabanından döner.
 * Frontend bu değere güvenir; sunucu tarafında yetki doğrulama zorunludur.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  if (!db) {
    return NextResponse.json({
      plan: "free",
      status: "active",
      endsAt: null,
      configured: false,
    });
  }

  const user = await db
    .select({
      plan: users.plan,
      subscriptionStatus: users.subscription_status,
      subscriptionEndsAt: users.subscription_ends_at,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user.length) {
    return NextResponse.json({ error: "user-not-found" }, { status: 404 });
  }

  const u = user[0];
  const endsAt = u.subscriptionEndsAt ? new Date(u.subscriptionEndsAt).toISOString() : null;

  return NextResponse.json({
    plan: u.plan,
    status: u.subscriptionStatus,
    endsAt,
    configured: true,
  });
}
