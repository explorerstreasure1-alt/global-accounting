import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/better-auth";
import { pool } from "@/db";
import { verifyStoredPassword } from "@/lib/auth/password";

export const dynamic = "force-dynamic";

/** E-postayı loglama için maskeler (hassas veri sızdırmamak için). */
function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 1) return "***";
  return email[0] + "***@" + email.slice(at + 1);
}

export async function POST(req: NextRequest) {
  let body: { email?: unknown; password?: unknown } | undefined;
  try {
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
    }
    const { email, password } = body ?? {};

    if (!email || !password) {
      return NextResponse.json(
        { error: "email_and_password_required" },
        { status: 400 },
      );
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const maskedEmail = maskEmail(normalizedEmail);

    // Eski users.password_hash kayıtlarını zarar vermeden Better Auth credential'a köprüle.
    if (pool) {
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

      if (!user) {
        console.log("[auth login] user_not_found", { email: maskedEmail });
        return NextResponse.json(
          { error: "invalid_credentials" },
          { status: 401 },
        );
      }

      const credential = await pool.query(
        `SELECT id, account_id, password
         FROM accounts
         WHERE user_id = $1 AND provider_id = 'credential'
         LIMIT 1`,
        [user.id],
      );

      let passwordMatches = false;
      if (credential.rows.length && credential.rows[0].password) {
        passwordMatches = await verifyStoredPassword({
          hash: String(credential.rows[0].password),
          password: String(password),
        });
      } else if (user.password_hash) {
        passwordMatches = await verifyStoredPassword({
          hash: String(user.password_hash),
          password: String(password),
        });
      }

      // Parola doğrulama sonucu hassas veri içermeyen şekilde loglanır.
      console.log("[auth login] password_check", {
        email: maskedEmail,
        userId: user.id,
        passwordMatch: passwordMatches,
        hasCredential: credential.rows.length > 0,
        hasPasswordHash: Boolean(user.password_hash),
      });

      if (!passwordMatches) {
        return NextResponse.json(
          { error: "invalid_credentials" },
          { status: 401 },
        );
      }

      if (credential.rows.length) {
        if (!credential.rows[0].password || credential.rows[0].account_id !== user.id) {
          await pool.query(
            `UPDATE accounts
             SET password = COALESCE(password, $1), account_id = $2, updated_at = NOW()
             WHERE id = $3`,
            [user.password_hash, user.id, credential.rows[0].id],
          );
        }
      } else {
        await pool.query(
          `INSERT INTO accounts
           (id, account_id, provider_id, user_id, password, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, 'credential', $1, $2, NOW(), NOW())`,
          [user.id, user.password_hash],
        );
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

    const setCookieCount = nativeResponse instanceof Response
      ? nativeResponse.headers.getSetCookie?.().length ?? 0
      : 0;

    // Better Auth session oluşturma sonucu ve cookie varlığı loglanır (değer olmadan).
    console.log("[auth login] better_auth_response", {
      email: maskedEmail,
      sessionCreated: Boolean(session),
      hasSetCookie: setCookieCount > 0,
      setCookieCount,
    });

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

    // Better Auth'tan gelen Set-Cookie başlıklarını yanıta aktar.
    // Bazı Better Auth sürümleri Response yerine düz nesne döndürebilir;
    // iki durumu da kapsamak için her iki yolu da deniyoruz.
    let cookieHeaders: string[] = [];
    if (nativeResponse instanceof Response) {
      cookieHeaders = nativeResponse.headers.getSetCookie?.() ?? [];
    } else if (nativeResponse && typeof nativeResponse === "object") {
      const headers = (nativeResponse as any).headers;
      if (headers && typeof headers.getSetCookie === "function") {
        cookieHeaders = headers.getSetCookie() ?? [];
      } else if (headers && typeof headers.get === "function") {
        const raw = headers.get("set-cookie");
        if (raw) cookieHeaders = Array.isArray(raw) ? raw : [raw];
      }
    }

    for (const cookieHeader of cookieHeaders) {
      result.headers.append("set-cookie", cookieHeader);
    }

    // Aktarılan çerez isimlerini (değerleri olmadan) logla.
    const forwardedCookieNames = cookieHeaders.map((h) => {
      const m = h.match(/^([^=]+)=/);
      return m ? m[1] : "unknown";
    });

    // Başarılı giriş sonucu loglanır (kullanıcı ID'si hariç hassas veri yok).
    console.log("[auth login] success", {
      email: maskedEmail,
      userId: session.user?.id,
      cookiesForwarded: cookieHeaders.length,
      forwardedCookieNames,
    });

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
      console.log("[auth login] invalid_credentials", {
        email: maskEmail(String(body?.email ?? "")),
      });
      return NextResponse.json(
        { error: "invalid_credentials" },
        { status: 401 },
      );
    }

    console.error("[auth login] server_error", {
      email: maskEmail(String(body?.email ?? "")),
      error: String(e?.message || e),
    });
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
