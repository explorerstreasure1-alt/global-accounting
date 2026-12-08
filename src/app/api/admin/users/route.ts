import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "@/lib/auth";
import { findUserById, listAllUsers, updateUserPin, type UserProfile } from "@/lib/auth";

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

export async function GET() {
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

    const users = await listAllUsers();
    return NextResponse.json({
      ok: true,
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        anneAdi: u.anneAdi,
        telefon: u.telefon,
        role: u.role,
        // Hassas bilgiler (pinKodu, gizliNesne) yönetici panelinde gösterilmez.
      })),
    });
  } catch (e: any) {
    console.error("[admin users]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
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

    const body = await req.json();
    const { targetUserId, pinKodu } = body;

    if (!targetUserId || !pinKodu) {
      return NextResponse.json({ error: "user-id-and-pin-required" }, { status: 400 });
    }

    if (typeof pinKodu !== "string" || pinKodu.trim().length !== 6) {
      return NextResponse.json({ error: "pin-must-be-6-chars" }, { status: 400 });
    }

    const ok = await updateUserPin(targetUserId, pinKodu.trim());
    if (!ok) {
      return NextResponse.json({ error: "user-not-found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, message: "pin-guncellendi" });
  } catch (e: any) {
    console.error("[admin users pin]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
