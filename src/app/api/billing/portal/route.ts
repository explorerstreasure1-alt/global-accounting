import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

/**
 * Polar Customer Portal.
 * Sunucu tarafında oturum kontrolü yapılır; kullanıcının Polar customer ID'si
 * kullanılarak portal erişimi sağlanır. Gizli anahtar yalnızca sunucuda.
 */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const userEmail = session.user.email;

    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }

    const user = await db
      .select({
        email: users.email,
        plan: users.plan,
        subscriptionStatus: users.subscription_status,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user.length) {
      return NextResponse.json({ error: "user-not-found" }, { status: 404 });
    }

    const res = await fetch("https://api.polar.sh/v1/customers/portal", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.POLAR_ACCESS_TOKEN}`,
      },
      body: JSON.stringify({
        organization_id: process.env.POLAR_ORGANIZATION_ID,
        customer_email: user[0].email || userEmail,
        return_url: `${process.env.NEXTAUTH_URL || "http://localhost:3001"}/app?portal=success`,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json(
        { error: `portal-failed: ${res.status} ${text.slice(0, 200)}` },
        { status: 502 },
      );
    }

    const json = await res.json() as { url?: string };
    if (!json?.url) {
      return NextResponse.json({ error: "portal-url-missing" }, { status: 502 });
    }

    return NextResponse.json({ url: json.url });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "portal-failed" }, { status: 500 });
  }
}
