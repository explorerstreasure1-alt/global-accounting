import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminOturumGecerli } from "@/lib/admin-guv";
import { db } from "@/db";
import { users, adminAuditLog } from "@/db/schema";
import { eq } from "drizzle-orm";
import crypto from "crypto";
import bcrypt from "bcryptjs";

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

    // Kullanıcı var mı?
    const user = await db
      .select({ id: users.id, email: users.email, name: users.name })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!user.length) {
      return NextResponse.json({ error: "kullanici_bulunamadi" }, { status: 404 });
    }

    const targetUser = user[0];

    // Yeni 6 haneli PIN üret (benzersizlik kontrolü)
    let pinKodu: string | null = null;
    let attempts = 0;
    while (attempts < 100) {
      const candidate = crypto.randomInt(100_000, 1_000_000).toString().padStart(6, "0");
      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.pinKodu, candidate))
        .limit(1);
      if (!existing.length) {
        pinKodu = candidate;
        break;
      }
      attempts += 1;
    }
    if (!pinKodu) {
      return NextResponse.json({ error: "pin_uretilemedi" }, { status: 500 });
    }

    // PIN'i hash'le
    const pinHash = await bcrypt.hash(pinKodu, 12);

    // Mevcut pinResetCount'u al
    const current = await db
      .select({ pinResetCount: users.pinResetCount })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    const nextResetCount = Number(current[0]?.pinResetCount ?? 0) + 1;

    // Kullanıcıya yeni PIN ata (hash'li)
    await db
      .update(users)
      .set({
        pinKodu: pinHash,
        pinCreatedAt: new Date(),
        pinStatus: "active",
        pinResetCount: nextResetCount,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id));

    // Audit log
    await db.insert(adminAuditLog).values({
      adminId,
      adminEmail,
      action: "pin_reset",
      targetUserId: id,
      targetEmail: targetUser.email,
      details: `Yönetici tarafından PIN sıfırlandı. Neden: ${reason || "belirtilmedi"}. Yeni PIN üretildi ve güvenli şekilde iletildi.`,
      ip: ip || null,
    });

    // PIN sadece bu yanıtta bir kez döndürülür
    return NextResponse.json({
      ok: true,
      message: "PIN başarıyla sıfırlandı.",
      pinKodu, // plain PIN yalnızca bu yanıtta
      targetUser: {
        id: targetUser.id,
        email: targetUser.email,
        name: targetUser.name,
      },
      pinCreatedAt: new Date().toISOString(),
    }, { headers: KORUNAN });
  } catch (e: any) {
    console.error("[admin users reset-pin]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
