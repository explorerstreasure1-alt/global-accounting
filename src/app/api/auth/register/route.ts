import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/better-auth";
import { db, pool } from "@/db";
import { ensureBetterAuthAccountsSchema } from "@/lib/auth-schema";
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

    // Better Auth hatayı gizleyebildiği için kurulumdan önce eksik accounts sütunlarını güvenli ekle.
    stage = "schema-preflight";
    if (pool) {
      await ensureBetterAuthAccountsSchema(pool);
      const columnResult = await pool.query(
        `SELECT expected.column_name
         FROM (VALUES
           ('id'), ('email'), ('name'), ('password_hash'), ('role'), ('email_verified'),
           ('image'), ('anne_adi'), ('gizli_nesne'), ('telefon'), ('pin_kodu'),
           ('secret_object'), ('phone_last4'), ('secret_answer'), ('recovery_pin'), ('plan'),
           ('subscription_status'), ('subscription_ends_at'), ('created_at'), ('updated_at'),
           ('password_reset_token'), ('password_reset_expires'), ('password_reset_approved'),
           ('recovery_attempts'), ('recovery_locked_until'), ('pin_created_at'),
           ('pin_status'), ('pin_reset_count')
         ) AS expected(column_name)
         LEFT JOIN information_schema.columns actual
           ON actual.table_schema = current_schema()
          AND actual.table_name = 'users'
          AND actual.column_name = expected.column_name
         WHERE actual.column_name IS NULL`,
      );
      const missingColumns = columnResult.rows.map((row: { column_name: string }) => row.column_name);
      if (missingColumns.length) {
        return NextResponse.json(
          {
            error: "SCHEMA_MISSING_COLUMNS",
            stage,
            code: "42703",
            detail: missingColumns.join(", "),
          },
          { status: 500 },
        );
      }

      const tableResult = await pool.query(
        `SELECT table_name
         FROM information_schema.tables
         WHERE table_schema = current_schema()
           AND table_name IN ('users', 'sessions', 'accounts', 'verifications')`,
      );
      const existingTables = new Set(tableResult.rows.map((row: { table_name: string }) => row.table_name));
      const missingTables = ["users", "sessions", "accounts", "verifications"]
        .filter((tableName) => !existingTables.has(tableName));
      if (missingTables.length) {
        return NextResponse.json(
          {
            error: "SCHEMA_MISSING_TABLES",
            stage,
            code: "42P01",
            detail: missingTables.join(", "),
          },
          { status: 500 },
        );
      }

      const authColumnResult = await pool.query(
        `SELECT table_name, column_name, data_type, column_default, is_nullable
         FROM information_schema.columns
         WHERE table_schema = current_schema()
           AND (
             (table_name = 'accounts' AND column_name IN ('id', 'account_id', 'provider_id', 'user_id', 'password', 'created_at', 'updated_at'))
             OR (table_name = 'sessions' AND column_name IN ('id', 'token', 'user_id', 'expires_at', 'created_at', 'updated_at'))
           )`,
      );
      const accountColumns = authColumnResult.rows.filter((row: { table_name: string }) => row.table_name === "accounts");
      const accountId = accountColumns.find((row: { column_name: string }) => row.column_name === "id");
      const accountUserId = accountColumns.find((row: { column_name: string }) => row.column_name === "user_id");
      const mismatches: string[] = [];
      if (accountId?.data_type !== "uuid" || !String(accountId?.column_default || "").includes("gen_random_uuid")) {
        mismatches.push("accounts.id_uuid_default");
      }
      if (accountUserId?.data_type !== "uuid") {
        mismatches.push("accounts.user_id_uuid");
      }
      if (mismatches.length) {
        return NextResponse.json(
          {
            error: "SCHEMA_AUTH_ID_MISMATCH",
            stage,
            code: "22P02",
            detail: mismatches.join(", "),
            actualTypes: {
              accountsId: accountId?.data_type || null,
              accountsUserId: accountUserId?.data_type || null,
            },
          },
          { status: 500 },
        );
      }

      const requiredAccountColumns = [
        "id", "account_id", "provider_id", "user_id", "password",
        "created_at", "updated_at",
      ];
      const missingAccountColumns = requiredAccountColumns.filter(
        (columnName) => !accountColumns.some((row: { column_name: string }) => row.column_name === columnName),
      );
      if (missingAccountColumns.length) {
        return NextResponse.json(
          {
            error: "SCHEMA_ACCOUNTS_MISSING_COLUMNS",
            stage,
            code: "42703",
            detail: missingAccountColumns.join(", "),
          },
          { status: 500 },
        );
      }
    }

    // Aynı e-posta için kısmi/tamamlanmış kullanıcı kalmışsa Better Auth'u tekrar çağırma.
    stage = "check-existing-email";
    const normalizedEmail = String(email).trim().toLowerCase();
    if (pool) {
      const existingUser = await pool.query(
        `SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1`,
        [normalizedEmail],
      );
      if (existingUser.rows.length) {
        return NextResponse.json(
          {
            error: "EMAIL_ALREADY_EXISTS",
            stage,
            code: "23505",
            detail: "Bu e-posta adresi için bir kullanıcı kaydı zaten mevcut. Giriş yapın veya başka bir e-posta kullanın.",
          },
          { status: 409 },
        );
      }
    }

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

    const signUpData = (typeof (signUpResponse as any)?.json === "function"
      ? await (signUpResponse as any).json()
      : signUpResponse) as any;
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
    const cause = e?.cause || e?.originalError || null;
    console.error("[auth register]", {
      message: e?.message || String(e),
      code: e?.code || cause?.code,
      detail: e?.detail || cause?.detail,
      constraint: e?.constraint || cause?.constraint,
      table: e?.table || cause?.table,
      column: e?.column || cause?.column,
      causeCode: cause?.code,
      causeMessage: cause?.message,
    });
    return NextResponse.json(
      {
        error: "server_error",
        stage,
        code: e?.code || cause?.code,
        detail: e?.detail || cause?.detail,
        message: e?.message || null,
        causeCode: cause?.code,
        causeMessage: cause?.message,
      },
      { status: 500 },
    );
  }
}
