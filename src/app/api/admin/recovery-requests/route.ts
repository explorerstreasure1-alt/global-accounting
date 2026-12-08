import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminOturumGecerli } from "@/lib/admin-guv";
import { db } from "@/db";
import { accountRecoveryRequests, users } from "@/db/schema";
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
        id: accountRecoveryRequests.id,
        userId: accountRecoveryRequests.userId,
        email: accountRecoveryRequests.email,
        requestedAt: accountRecoveryRequests.requestedAt,
        approvedByAdminId: accountRecoveryRequests.approvedByAdminId,
        approvedAt: accountRecoveryRequests.approvedAt,
        status: accountRecoveryRequests.status,
        token: accountRecoveryRequests.token,
        expiresAt: accountRecoveryRequests.expiresAt,
        ip: accountRecoveryRequests.ip,
        createdAt: accountRecoveryRequests.createdAt,
        userName: users.name,
      })
      .from(accountRecoveryRequests)
      .leftJoin(users, eq(accountRecoveryRequests.userId, users.id))
      .orderBy(desc(accountRecoveryRequests.createdAt));

    return NextResponse.json({ ok: true, requests: rows }, { headers: KORUNAN });
  } catch (e: any) {
    console.error("[admin recovery-requests]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
