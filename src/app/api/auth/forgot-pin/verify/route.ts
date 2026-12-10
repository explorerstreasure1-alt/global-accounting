import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users, accountRecoveryRequests } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import bcrypt from "bcryptjs";
import crypto from "crypto";

export const dynamic = "force-dynamic";

const MAX_DENEME = 3;
const KILIT_SURE = 60 * 60 * 1000; // 1 saat kilit

const ILETISIM = {
  whatsapp: "+905522678192",
  email: "tanergulbass5@gmail.com",
  mesaj:
    "3 kez yanlış girdiğiniz için şifre yenileme kilitlendi. Lütfen yöneticiyle iletişime geçin: WhatsApp +905522678192 veya E-posta tanergulbass5@gmail.com",
};

const PG_ERROR_FIELDS = ["code", "message", "detail", "constraint", "table", "column"] as const;

function safeErrorText(value: unknown, sensitiveValues: string[]): string | undefined {
  if (typeof value !== "string") return undefined;

  let text = value.slice(0, 2000);
  for (const sensitiveValue of sensitiveValues) {
    if (sensitiveValue.length < 2 || sensitiveValue.length > 512) continue;
    const escaped = sensitiveValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(escaped, "gi"), "[REDACTED]");
  }

  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .replace(/\b[0-9a-f]{8}-[0-9a-f-]{27}\b/gi, "[REDACTED_ID]")
    .replace(/\b\d{6,}\b/g, "[REDACTED_NUMBER]")
    .replace(/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/g, "[REDACTED_HASH]")
    .replace(/\b[0-9a-f]{64,}\b/gi, "[REDACTED_TOKEN]")
    .replace(/\bparams?\s*:[\s\S]*$/i, "params: [REDACTED]")
    .slice(0, 1000);
}

function safePostgresError(error: unknown, sensitiveValues: string[]) {
  const chain: Record<string, string>[] = [];
  const visited = new Set<object>();
  let current: unknown = error;

  for (let depth = 0; depth < 3 && current; depth += 1) {
    if (typeof current !== "object") {
      const message = safeErrorText(String(current), sensitiveValues);
      if (message) chain.push({ message });
      break;
    }
    if (visited.has(current)) break;
    visited.add(current);

    const errorRecord = current as Record<string, unknown>;
    const safeFields: Record<string, string> = {};
    for (const field of PG_ERROR_FIELDS) {
      const safeValue = safeErrorText(errorRecord[field], sensitiveValues);
      if (safeValue) safeFields[field] = safeValue;
    }
    if (Object.keys(safeFields).length) chain.push(safeFields);

    current = errorRecord.cause;
  }

  return {
    error: chain[0] ?? { message: "Database error details unavailable" },
    cause: chain.slice(1),
  };
}

export async function POST(req: NextRequest) {
  const sensitiveValues: string[] = [];
  try {
    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }

    let body: { email?: unknown; anneAdi?: unknown; telefon?: unknown; gizliNesne?: unknown; pinKodu?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
    }
    const { email, anneAdi, telefon, gizliNesne, pinKodu } = body;
    for (const value of Object.values(body)) {
      if (typeof value === "string") sensitiveValues.push(value);
    }

    if (!email || !anneAdi || !telefon || !gizliNesne || !pinKodu) {
      return NextResponse.json(
        { error: "all_fields_required" },
        { status: 400 },
      );
    }

    const emailLower = String(email).trim().toLowerCase();

    const user = await db
      .select()
      .from(users)
      .where(eq(users.email, emailLower))
      .limit(1);

    if (user.length === 0) {
      // E-posta varlığını sızdırmamak için aynı hata dönülür
      return NextResponse.json(
        { error: "dogrulama_basarisiz", whatsapp: ILETISIM.whatsapp, email: ILETISIM.email },
        { status: 400 },
      );
    }

    const u = user[0];
    sensitiveValues.push(u.id, u.email);

    // Kilit kontrolü
    const lockedUntil = u.recoveryLockedUntil
      ? new Date(u.recoveryLockedUntil)
      : null;
    if (lockedUntil && lockedUntil > new Date()) {
      return NextResponse.json(
        { error: "hesap_gecici_kilidi", message: ILETISIM.mesaj, whatsapp: ILETISIM.whatsapp, email: ILETISIM.email },
        { status: 429 },
      );
    }

    // Doğrulama
    const anneAdiMatch =
      String(u.anneAdi ?? "").trim().toUpperCase().slice(0, 3) ===
      String(anneAdi).trim().toUpperCase().slice(0, 3);

    const telefonMatch =
      String(u.telefon ?? "").trim().slice(-4) === String(telefon).trim().slice(-4);

    const gizliNesneMatch =
      String(u.gizliNesne ?? "").trim() === String(gizliNesne).trim();

    // PIN hash ile karşılaştır (veritabanında açık metin yok)
    const pinMatch = await bcrypt.compare(String(pinKodu).trim(), String(u.pinKodu ?? ""));

    const dogru = anneAdiMatch && telefonMatch && gizliNesneMatch && pinMatch;

    if (!dogru) {
      // Deneme sayacını artır
      const yeniDeneme = Number(u.recoveryAttempts || 0) + 1;
      const update: any = { recoveryAttempts: yeniDeneme };

      if (yeniDeneme >= MAX_DENEME) {
        update.recoveryLockedUntil = new Date(Date.now() + KILIT_SURE);
      }

      await db.update(users).set(update).where(eq(users.id, u.id));

      return NextResponse.json(
        {
          error: "dogrulama_basarisiz",
          message: "Bilgileriniz eşleşmedi.",
          whatsapp: ILETISIM.whatsapp,
          email: ILETISIM.email,
          deneme: yeniDeneme,
          kilit: yeniDeneme >= MAX_DENEME,
        },
        { status: 400 },
      );
    }

    // Başarılı → deneme sayacını sıfırla, kilidi aç
    await db
      .update(users)
      .set({ recoveryAttempts: 0, recoveryLockedUntil: null })
      .where(eq(users.id, u.id));

    // Aktif bekleyen kurtarma talebini onayla
    await db
      .update(accountRecoveryRequests)
      .set({ status: "approved", approvedAt: new Date() })
      .where(
        and(
          eq(accountRecoveryRequests.userId, u.id),
          eq(accountRecoveryRequests.status, "pending"),
        ),
      );

    // Şifre sıfırlama token'ı üret (1 saat geçerli)
    const resetToken = crypto.randomBytes(32).toString("hex");
    sensitiveValues.push(resetToken);
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000);

    await db
      .update(users)
      .set({
        passwordResetToken: resetToken,
        passwordResetExpires: resetExpires,
        passwordResetApproved: true,
      })
      .where(eq(users.id, u.id));

    const response = NextResponse.json({
      ok: true,
      message: "Doğrulama başarılı. Yeni şifre girin.",
      expiresAt: resetExpires.toISOString(),
      userId: u.id,
    });
    response.cookies.set("password-reset-token", resetToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/auth",
      maxAge: 60 * 60,
    });
    return response;
  } catch (error) {
    console.error(
      "[forgot-pin verify]",
      JSON.stringify(safePostgresError(error, sensitiveValues)),
    );
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
