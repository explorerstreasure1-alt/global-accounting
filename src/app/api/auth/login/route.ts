import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/better-auth";
import { pool } from "@/db";
import bcrypt from "bcryptjs";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { ensureBetterAuthAccountsSchema } from "@/lib/auth-schema";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    let body: { email?: unknown; password?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
    }
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { error: "email_and_password_required" },
        { status: 400 },
      );
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    // Eski users.password_hash kayıtlarını zarar vermeden Better Auth credential'a köprüle.
    if (pool) {
      await ensureBetterAuthAccountsSchema(pool);
      const legacyUser = await pool.query(
        `SELECT id, password_hash
         FROM users
         WHERE lower(email) = lower($1)
         LIMIT 1`,
        [normalizedEmail],
      );

      const user = legacyUser.rows[0] as
        | { id: string; password_hash: string | null }
        | undefined;

      if (user?.password_hash) {
        const credential = await pool.query(
          `SELECT id, password
           FROM accounts
           WHERE user_id = $1 AND provider_id = 'credential'
           LIMIT 1`,
          [user.id],
        );

        let passwordMatches = false;
        if (credential.rows.length && credential.rows[0].password) {
          passwordMatches = String(credential.rows[0].password).includes(":")
            ? await verifyPassword({ hash: String(credential.rows[0].password), password: String(password) })
            : false;
        } else {
          const legacyHash = String(user.password_hash);
          passwordMatches = legacyHash.startsWith("$2")
            ? await bcrypt.compare(String(password), legacyHash)
            : legacyHash.includes(":")
              ? await verifyPassword({ hash: legacyHash, password: String(password) })
              : false;
        }

        if (!passwordMatches) {
          return NextResponse.json(
            { error: "invalid_credentials" },
            { status: 401 },
          );
        }

        if (passwordMatches) {
          const betterAuthPassword = await hashPassword(String(password));

          if (credential.rows.length) {
            await pool.query(
              `UPDATE accounts
               SET password = $1, account_id = $2, updated_at = NOW()
               WHERE id = $3`,
              [betterAuthPassword, user.id, credential.rows[0].id],
            );
          } else {
            await pool.query(
              `INSERT INTO accounts
               (id, account_id, provider_id, user_id, password, created_at, updated_at)
               VALUES (gen_random_uuid(), $1, 'credential', $1, $2, NOW(), NOW())`,
              [user.id, betterAuthPassword],
            );
          }
        }
      }
    }

    const nativeRequest = new Request(
      new URL("/api/auth/sign-in/email", req.url),
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: req.headers.get("origin") || new URL(req.url).origin,
          ...(req.headers.get("user-agent")
            ? { "user-agent": req.headers.get("user-agent") as string }
            : {}),
        },
        body: JSON.stringify({ email: normalizedEmail, password }),
      },
    );

    const nativeResponse = await auth.handler(nativeRequest);

    // Better Auth sürümlerde Response veya doğrudan JSON nesnesi döndürebilir.
    const data = (typeof (nativeResponse as any)?.json === "function"
      ? await (nativeResponse as any).json()
      : nativeResponse) as any;

    const session = data?.session
      ?? (data?.token && data?.user
        ? { token: data.token, user: data.user }
        : null);

    if (!session) {
      if (nativeResponse instanceof Response) {
        return nativeResponse;
      }
      return NextResponse.json(
        { error: "invalid_credentials" },
        { status: 401 },
      );
    }

    const result = NextResponse.json({
      ok: true,
      user: session.user,
      session,
    });

    if (nativeResponse instanceof Response) {
      for (const cookieHeader of nativeResponse.headers.getSetCookie?.() ?? []) {
        result.headers.append("set-cookie", cookieHeader);
      }
      const nativeCookie = nativeResponse.headers.get("set-cookie");
      if (nativeCookie && !nativeResponse.headers.getSetCookie?.().length) {
        result.headers.append("set-cookie", nativeCookie);
      }
    }

    return result;
  } catch (e: any) {
    const message = [
      e?.message,
      e?.body?.message,
      e?.statusText,
    ].filter(Boolean).join(" ").toLowerCase();

    if (
      e?.statusCode === 401
      || e?.statusCode === 403
      || e?.body?.code === "INVALID_PASSWORD"
      || e?.body?.code === "INVALID_EMAIL_OR_PASSWORD"
      || message.includes("invalid password")
      || message.includes("invalid email or password")
      || message.includes("invalid_credentials")
      || message.includes("user not found")
    ) {
      return NextResponse.json(
        { error: "invalid_credentials" },
        { status: 401 },
      );
    }

    console.error("[auth login]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
