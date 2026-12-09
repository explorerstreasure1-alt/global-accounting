import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users, accountRecoveryRequests } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import crypto from "crypto";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }

    let body: { email?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
    }
    const { email } = body;

    if (!email) {
      return NextResponse.json({ error: "email_zorunlu" }, { status: 400 });
    }

    const emailLower = String(email).trim().toLowerCase();

    const user = await db
      .select({ id: users.id, email: users.email, recoveryLockedUntil: users.recoveryLockedUntil })
      .from(users)
      .where(eq(users.email, emailLower))
      .limit(1);

    if (!user.length) {
      // E-posta varlığını sızdırmamak için aynı başarı mesajı dönülür
      return NextResponse.json({
        ok: true,
        message: "E-posta varsa kurtarma talebi oluşturuldu.",
      });
    }

    const u = user[0];

    // Kilit kontrolü
    const lockedUntil = u.recoveryLockedUntil
      ? new Date(u.recoveryLockedUntil)
      : null;
    if (lockedUntil && lockedUntil > new Date()) {
      return NextResponse.json(
        { error: "hesap_gecici_kilidi", message: "Çok fazla hatalı deneme. Daha sonra tekrar deneyin." },
        { status: 429 },
      );
    }

    // Önceki bekleyen talebi iptal et (tek aktif talep kuralı)
    await db
      .update(accountRecoveryRequests)
      .set({ status: "rejected" })
      .where(
        and(
          eq(accountRecoveryRequests.userId, u.id),
          eq(accountRecoveryRequests.status, "pending"),
        ),
      );

    // Yeni kurtarma talebi oluştur
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 saat

    await db.insert(accountRecoveryRequests).values({
      userId: u.id,
      email: emailLower,
      status: "pending",
      token,
      expiresAt,
      ip: null, // IP middleware'den gelirse eklenebilir
    });

    return NextResponse.json({
      ok: true,
      message: "Kurtarma talebi oluşturuldu. Doğrulama adımlarına devam edin.",
      token,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (e: any) {
    console.error("[auth forgot-pin start]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
