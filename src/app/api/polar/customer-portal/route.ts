import { NextResponse, type NextRequest } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { db } from "@/db";
import { businesses } from "@/db/schema";
import { eq } from "drizzle-orm";

/**
 * Polar Customer Portal rotasi.
 * Kimlik dogrulanmis kullanici icin Polar abonelik yonetim sayfasi URL'si dondurur.
 * Gizli POLAR_ACCESS_TOKEN sadece sunucu tarafinda kullanilir.
 */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "not_authenticated" }, { status: 401 });
    }
    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }
    if (!process.env.POLAR_ACCESS_TOKEN) {
      return NextResponse.json({ error: "billing-not-configured" }, { status: 500 });
    }

    const biz = await db
      .select({ polarCustomerId: businesses.polarCustomerId })
      .from(businesses)
      .where(eq(businesses.ownerId, user.userId))
      .limit(1);

    const customerId = biz.length ? biz[0].polarCustomerId : null;
    if (!customerId) {
      return NextResponse.json(
        { error: "no-polar-customer", message: "Polar musterisi bulunamadi." },
        { status: 400 },
      );
    }

    const res = await fetch(
      `https://api.polar.sh/v1/customers/${encodeURIComponent(customerId)}/portal`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${process.env.POLAR_ACCESS_TOKEN}`,
        },
      },
    );

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json(
        { error: "portal-failed", detail: text.slice(0, 300) },
        { status: 502 },
      );
    }

    const json = await res.json().catch(() => ({}));
    return NextResponse.json({
      portalUrl: json?.url ?? json?.customer_portal_url ?? null,
    });
  } catch (e: any) {
    console.error("[polar customer-portal]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
