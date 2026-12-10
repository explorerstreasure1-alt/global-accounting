import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/better-auth";
import { pool } from "@/db";
import { verifyStoredPassword } from "@/lib/auth/password";

export const dynamic = "force-dynamic";

/** Mask email for logging (prevent sensitive data leak). */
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

    // Link legacy users.password_hash records to Better Auth credential without damage.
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

      // Log password check result without sensitive data.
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

    // Better Auth's auth.handler() returns an H3 response object when called
    // directly (not via toNextJsHandler). H3 responses don't have .json();
    // the JSON body is in the .body property. Handle both cases.
    let data: any;
    if (typeof nativeResponse?.json === "function") {
      data = await nativeResponse.json();
    } else if (nativeResponse?.body !== undefined) {
      const bodyStr =
        typeof nativeResponse.body === "string"
          ? nativeResponse.body
          : Buffer.from(nativeResponse.body as any).toString();
      data = JSON.parse(bodyStr);
    } else {
      data = nativeResponse;
    }

    // Better Auth sign-in/email returns { token, user, redirect, url }
    // at top level — NOT inside a nested "session" object.
    const sessionToken = data?.token ?? data?.session?.token;
    const sessionUser = data?.user ?? data?.session?.user;

    const session = sessionToken && sessionUser
      ? { token: sessionToken, user: sessionUser }
      : null;

    // Extract Set-Cookie headers from Better Auth response.
    // Handle: standard Response, H3 Response (headers object), plain object.
    let cookieHeaders: string[] = [];
    if (nativeResponse instanceof Response) {
      cookieHeaders = nativeResponse.headers.getSetCookie?.() ?? [];
    } else if (nativeResponse && typeof nativeResponse === "object") {
      const headers = (nativeResponse as any).headers;
      if (headers && typeof headers.getSetCookie === "function") {
        cookieHeaders = headers.getSetCookie() ?? [];
      } else if (headers && typeof headers.get === "function") {
        const raw = headers.get("set-cookie");
        if (raw) {
          cookieHeaders = Array.isArray(raw)
            ? raw
            : String(raw).split(/,\s*(?=[^=]+=)/);
        }
      } else if (headers && typeof headers === "object") {
        // H3 headers are a plain object
        const raw = headers["set-cookie"];
        if (raw) cookieHeaders = Array.isArray(raw) ? raw : [raw];
      }
    }

    // Also try to extract session token from Set-Cookie header value
    // if response body didn't include it.
    let tokenFromCookie: string | null = null;
    if (!sessionToken && cookieHeaders.length > 0) {
      const cookieName = process.env.NODE_ENV === "production"
        ? "__Secure-better-auth.session_token"
        : "better-auth.session_token";
      for (const ch of cookieHeaders) {
        const m = ch.match(
          new RegExp(
            `${cookieName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}=([^;]+)`,
          ),
        );
        if (m) {
          tokenFromCookie = m[1];
          break;
        }
      }
    }

    const finalToken = sessionToken ?? tokenFromCookie;

    const result = NextResponse.json({
      ok: true,
      user: sessionUser,
      session: session ? { token: sessionToken, user: sessionUser } : null,
    });

    // Forward all Set-Cookie headers from Better Auth response.
    for (const cookieHeader of cookieHeaders) {
      result.headers.append("set-cookie", cookieHeader);
    }

    // Fallback: If no Set-Cookie was forwarded but we have a session token,
    // manually set the session cookie so the browser can store it and
    // middleware can read it on /app requests.
    if (cookieHeaders.length === 0 && finalToken) {
      const isProd = process.env.NODE_ENV === "production";
      const securePrefix = isProd ? "__Secure-" : "";
      const cookieName = `${securePrefix}better-auth.session_token`;
      const maxAge = 30 * 24 * 60 * 60; // 30 days
      const cookieValue = `${cookieName}=${finalToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isProd ? "; Secure" : ""}`;
      result.headers.append("set-cookie", cookieValue);
    }

    // Log all cookie names set (forwarded + manual), without values.
    const manuallySetCookie = cookieHeaders.length === 0 && finalToken
      ? [`${process.env.NODE_ENV === "production" ? "__Secure-" : ""}better-auth.session_token`]
      : [];
    const forwardedCookieNames = [
      ...cookieHeaders.map((h) => {
        const m = h.match(/^([^=]+)=/);
        return m ? m[1] : "unknown";
      }),
      ...manuallySetCookie,
    ];

    // Log successful login result (user ID only, no sensitive data).
    console.log("[auth login] success", {
      email: maskedEmail,
      userId: sessionUser?.id,
      cookiesForwarded: cookieHeaders.length + manuallySetCookie.length,
      forwardedCookieNames,
      cookieManuallySet: manuallySetCookie.length > 0,
      tokenFromCookie: Boolean(tokenFromCookie),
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
