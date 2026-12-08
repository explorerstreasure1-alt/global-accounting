import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminOturumGecerli } from "@/lib/admin-guv";
import { db } from "@/db";
import { accountRecoveryRequests, adminAuditLog } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

const KORUNAN = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }

    const store = await cookies();
    if (!adminOturumGecerli(store.get(ADMIN_COOKIE)?.value)) {
      return NextResponse.json({ error: "yetkisiz" }, { status: 401, headers: KORUNAN });
    }

    const { id } = await params;
    const body = await req.json();
    const { adminId, adminEmail, ip, reason } = body;

    if (!adminId || !adminEmail) {
      return NextResponse.json({ error: "admin_bilgileri_gerekli" }, { status: 400 });
    }

    const request = await db
      .select()
      .from(accountRecoveryRequests)
      .where(eq(accountRecoveryRequests.id, id))
      .limit(1);

    if (!request.length) {
      return NextResponse.json({ error: "talep_bulunamadi" }, { status: 404 });
    }

    const r = request[0];

    if (r.status !== "pending") {
      return NextResponse.json({ error: "talep_zaten_islendi" }, { status: 400 });
    }

    await db
      .update(accountRecoveryRequests)
      .set({ status: "rejected" })
      .where(eq(accountRecoveryRequests.id, id));

    // Audit log
    await db.insert(adminAuditLog).values({
      adminId,
      adminEmail,
      action: "recovery_rejected",
      targetUserId: r.userId,
      targetEmail: r.email,
      details: `Kurtarma talebi reddedildi. Neden: ${reason || "belirtilmedi"}`,
      ip: ip || null,
    });

    return NextResponse.json({ ok: true, message: "Kurtarma talebi reddedildi." }, { headers: KORUNAN });
  } catch (e: any) {
    console.error("[admin recovery-requests reject]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
