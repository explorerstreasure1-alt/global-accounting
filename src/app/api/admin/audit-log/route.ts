import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminOturumGecerli } from "@/lib/admin-guv";
import { db } from "@/db";
import { adminAuditLog, users } from "@/db/schema";
import { eq, desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

const KORUNAN = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }

    const store = await cookies();
    if (!adminOturumGecerli(store.get(ADMIN_COOKIE)?.value)) {
      return NextResponse.json({ error: "yetkisiz" }, { status: 401, headers: KORUNAN });
    }

    const rows = await db
      .select({
        id: adminAuditLog.id,
        adminId: adminAuditLog.adminId,
        adminEmail: adminAuditLog.adminEmail,
        action: adminAuditLog.action,
        targetUserId: adminAuditLog.targetUserId,
        targetEmail: adminAuditLog.targetEmail,
        details: adminAuditLog.details,
        createdAt: adminAuditLog.createdAt,
        ip: adminAuditLog.ip,
      })
      .from(adminAuditLog)
      .orderBy(desc(adminAuditLog.createdAt));

    return NextResponse.json({ ok: true, logs: rows }, { headers: KORUNAN });
  } catch (e: any) {
    console.error("[admin audit-log]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
