import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminOturumGecerli } from "@/lib/admin-guv";
import { db } from "@/db";
import { accountRecoveryRequests, users, adminAuditLog } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import crypto from "crypto";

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
    const { adminId, adminEmail, ip } = body;

    if (!adminId || !adminEmail) {
      return NextResponse.json({ error: "admin_bilgileri_gerekli" }, { status: 400 });
    }

    // Talep mevcut mu?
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

    // Süre kontrolü
    const expires = r.expiresAt ? new Date(r.expiresAt) : null;
    if (!expires || expires < new Date()) {
      await db
        .update(accountRecoveryRequests)
        .set({ status: "rejected" })
        .where(eq(accountRecoveryRequests.id, id));
      return NextResponse.json({ error: "talep_suresi_doldu" }, { status: 400 });
    }

    // Kullanıcı bilgileri
    const user = await db
      .select({ id: users.id, email: users.email, name: users.name })
      .from(users)
      .where(eq(users.id, r.userId))
      .limit(1);

    if (!user.length) {
      return NextResponse.json({ error: "kullanici_bulunamadi" }, { status: 404 });
    }

    const targetUser = user[0];

    // Yeni PIN üret
    const yeniPin = crypto.randomInt(100_000, 1_000_000).toString().padStart(6, "0");

    // Talep onaylandı
    await db
      .update(accountRecoveryRequests)
      .set({
        status: "approved",
        approvedByAdminId: adminId,
        approvedAt: new Date(),
      })
      .where(eq(accountRecoveryRequests.id, id));

    // Kullanıcıya yeni PIN ve şifre sıfırlama yetkisi ver
    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 saat

    await db
      .update(users)
      .set({
        pinKodu: yeniPin,
        passwordResetToken: resetToken,
        passwordResetExpires: resetExpires,
        passwordResetApproved: true,
        recoveryAttempts: 0,
        recoveryLockedUntil: null,
      })
      .where(eq(users.id, r.userId));

    // Audit log
    await db.insert(adminAuditLog).values({
      adminId,
      adminEmail,
      action: "recovery_approved",
      targetUserId: r.userId,
      targetEmail: r.email,
      details: `Yönetici onaylı kurtarma. Yeni PIN üretildi. Şifre sıfırlama token'ı üretildi.`,
      ip: ip || null,
    });

    return NextResponse.json({
      ok: true,
      message: "Kurtarma talebi onaylandı.",
      yeniPin, // Yönetici bu PIN'i kullanıcıya güvenli bir şekilde iletmelidir
      resetToken, // Yönetici bu token'ı kullanıcıya iletebilir veya kullanıcı doğrudan kullanabilir
      expiresAt: resetExpires.toISOString(),
      targetUser: {
        id: targetUser.id,
        email: targetUser.email,
        name: targetUser.name,
      },
    }, { headers: KORUNAN });
  } catch (e: any) {
    console.error("[admin recovery-requests approve]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
