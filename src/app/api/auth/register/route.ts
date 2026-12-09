import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/better-auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { gizliNesneGecerliMi, GIZLI_NESEN_SECENEKLER } from "@/lib/types";

/** 6 haneli benzersiz özel kod (PIN) üretir. Tüm kullanıcılarda farklı olmalı. */
function generatePin(): string {
  return crypto.randomInt(100_000, 1_000_000).toString().padStart(6, "0"); // 100000-999999
}

async function generateUniquePin(): Promise<string> {
  if (!db) throw new Error("veritabani-yok");
  let attempts = 0;
  while (attempts < 100) {
    const pin = generatePin();
    try {
      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.pinKodu, pin))
        .limit(1);
      if (!existing.length) return pin;
    } catch (e: any) {
      // PostgreSQL unique constraint violation (23505) — aynı anda iki kayıt aynı PIN'i aldıysa tekrar dene
      if (e?.code === "23505") {
        attempts += 1;
        continue;
      }
      throw e;
    }
    attempts += 1;
  }
  throw new Error("pin-benzersiz-degil");
}

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let stage = "request-validation";
  try {
    let body: { email?: unknown; password?: unknown; anneAdi?: unknown; gizliNesne?: unknown; telefon?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
    }
    const { email, password, anneAdi, gizliNesne, telefon } = body;

    // --- Validasyon ---
    if (!email || !password) {
      return NextResponse.json(
        { error: "email_and_password_required" },
        { status: 400 },
      );
    }
    if (typeof password !== "string" || password.length < 6) {
      return NextResponse.json({ error: "password_too_short" }, { status: 400 });
    }
    if (password.includes(" ")) {
      return NextResponse.json({ error: "password_no_spaces" }, { status: 400 });
    }
    if (!anneAdi || String(anneAdi).trim().length < 2) {
      return NextResponse.json(
        { error: "anne_adi_required" },
        { status: 400 },
      );
    }
    const gizliNesneSecim = String(gizliNesne ?? "").trim();
    if (!gizliNesneGecerliMi(gizliNesneSecim)) {
      return NextResponse.json(
        { error: "gizli_nesne_secim_gecersiz", secenekler: GIZLI_NESEN_SECENEKLER },
        { status: 400 },
      );
    }
    if (!telefon || String(telefon).trim().length < 7) {
      return NextResponse.json({ error: "telefon_required" }, { status: 400 });
    }

    const normalizedAnneAdi = String(anneAdi).trim().toUpperCase();
    const normalizedNesne = String(gizliNesne).trim();
    const normalizedTelefon = String(telefon).trim();

    // Better Auth ile e-posta + şifre kullanıcı oluştur (şifre bcrypt ile hash'lenir)
    stage = "better-auth-signup";
    const signUpResponse = await auth.api.signUpEmail({
      body: {
        email: String(email).trim().toLowerCase(),
        password,
        name: String(email).trim().split("@")[0],
      },
      headers: Object.fromEntries(req.headers.entries()),
    } as any);

    const signUpData = (await signUpResponse.json()) as any;
    if (!signUpData || !signUpData.user) {
      console.error("[auth register] Better Auth failed", {
        status: signUpResponse.status,
        response: signUpData,
      });
      return NextResponse.json(
        {
          error: "register_failed",
          details: signUpData?.message || signUpData?.error || null,
        },
        { status: signUpResponse.status || 400 },
      );
    }

    const userId = signUpData.user.id;

    // Benzersiz 6 haneli PIN üret
    stage = "generate-pin";
    const pinKodu = await generateUniquePin();

    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }

    // PIN'i hash'le (veritabanında açık metin tutulmaz)
    const pinHash = await bcrypt.hash(pinKodu, 12);

    stage = "update-user-profile";
    await db
      .update(users)
      .set({
        anneAdi: normalizedAnneAdi,
        gizliNesne: normalizedNesne,
        telefon: normalizedTelefon,
        pinKodu: pinHash, // hash'lenmiş PIN
        pinCreatedAt: new Date(),
        pinStatus: "active",
        pinResetCount: 0,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));

    // PIN sadece bu yanıtta bir kez döndürülür, kullanıcıya kopyalatılmalı
    return NextResponse.json({
      ok: true,
      user: { id: userId, email: signUpData.user.email },
      session: signUpData.session,
      pinKodu, // plain PIN yalnızca bu yanıtta, sonradan veritabanında yok
      warning:
        "BU 6 HANELI ÖZEL KODU (PIN) KOPYALAYIN VE GÜVENLI BİR YERE SAKLAYIN. Kodu kimseyle paylaşmayın. Pinizi unutursanız veya kaydederseniz hesap kurtarımı yalnızca yönetici ile mümkündür.",
    });
  } catch (e: any) {
    console.error("[auth register]", {
      message: e?.message || String(e),
      code: e?.code,
      detail: e?.detail,
      constraint: e?.constraint,
      table: e?.table,
      column: e?.column,
    });
    return NextResponse.json(
      {
        error: "server_error",
        stage,
        code: e?.code,
        detail: e?.detail,
        message: e?.message || null,
      },
      { status: 500 },
    );
  }
}
