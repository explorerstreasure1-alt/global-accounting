import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminOturumGecerli } from "@/lib/admin-guv";
import { getServerSession } from "@/lib/auth";
import { findUserById, listAllUsers, updateUserPin, type UserProfile } from "@/lib/auth";
import { db } from "@/db";
import { users, adminAuditLog } from "@/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

/**
 * Yönetici Paneli — Kullanıcı listesi ve PIN yönetimi.
 * Sadece 'admin' rolündeki kullanıcılar erişebilir.
 * Tüm kullanıcı kayıtları ve 6 haneli PIN kodları görüntülenebilir/güncellenebilir.
 */
export const dynamic = "force-dynamic";

async function requireAdmin(userId: string): Promise<boolean> {
  const me = await findUserById("");
  // findUserById boş string ile çalışmaz; yerine doğrudan session user email'ini kullanamıyoruz.
  // getServerSession'den user objesini alıp role'ünü kontrol etmek daha doğru.
  return false; // aşağıdaki POST/GET içinde role kontrolü yapılır
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const me = await findUserById(userId);
    if (!me || me.role !== "admin") {
      return NextResponse.json({ error: "forbidden-admin-only" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const emailSearch = searchParams.get("email")?.trim();

    let allUsers = await listAllUsers();

    // E-posta ile sunucu tarafında filtrele
    if (emailSearch) {
      const emailLower = emailSearch.toLowerCase();
      allUsers = allUsers.filter((u) => u.email.toLowerCase().includes(emailLower));
    }

    return NextResponse.json({
      ok: true,
      users: allUsers.map((u) => ({
        id: u.id,
        email: u.email,
        anneAdi: u.anneAdi,
        telefon: u.telefon,
        role: u.role,
        pinStatus: u.pinStatus,
        pinCreatedAt: u.pinCreatedAt,
        pinResetCount: u.pinResetCount,
        // Hassas bilgiler (pinKodu hash, gizliNesne) yönetici panelinde gösterilmez.
      })),
    });
  } catch (e: any) {
    console.error("[admin users]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }

    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const adminUserId = session.user.id;
    const me = await findUserById(adminUserId);
    if (!me || me.role !== "admin") {
      return NextResponse.json({ error: "forbidden-admin-only" }, { status: 403 });
    }

    let body: { targetUserId?: unknown; pinKodu?: unknown; ip?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
    }
    const { targetUserId, pinKodu, ip } = body;

    if (!targetUserId || !pinKodu) {
      return NextResponse.json({ error: "user-id-and-pin-required" }, { status: 400 });
    }

    if (typeof targetUserId !== "string") {
      return NextResponse.json({ error: "user-id-must-be-string" }, { status: 400 });
    }
    if (typeof pinKodu !== "string" || pinKodu.trim().length !== 6) {
      return NextResponse.json({ error: "pin-must-be-6-chars" }, { status: 400 });
    }

    // Hedef kullanıcı var mı?
    const targetUser = await findUserById(targetUserId);
    if (!targetUser) {
      return NextResponse.json({ error: "user-not-found" }, { status: 404 });
    }

    // PIN'i hash'le
    const pinHash = await bcrypt.hash(pinKodu.trim(), 12);

    // Mevcut pinResetCount'u al
    const current = await db
      .select({ pinResetCount: users.pinResetCount })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);
    const nextResetCount = Number(current[0]?.pinResetCount ?? 0) + 1;

    const ok = await updateUserPin(targetUserId, pinKodu.trim());
    if (!ok) {
      return NextResponse.json({ error: "user-not-found" }, { status: 404 });
    }

    // pinCreatedAt, pinStatus, pinResetCount güncelle (updateUserPin zaten yapıyor ama emin olmak için)
    await db
      .update(users)
      .set({
        pinCreatedAt: new Date(),
        pinStatus: "active",
        pinResetCount: nextResetCount,
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetUserId));

    // Audit log
    await db.insert(adminAuditLog).values({
      adminId: String(adminUserId),
      adminEmail: me.email,
      action: "pin_manual_update",
      targetUserId,
      targetEmail: targetUser.email,
      details: `Yönetici tarafından PIN manuel güncellendi.`,
      ip: typeof ip === "string" ? ip : null,
    });

    return NextResponse.json({ ok: true, message: "pin-guncellendi" });
  } catch (e: any) {
    console.error("[admin users pin]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
