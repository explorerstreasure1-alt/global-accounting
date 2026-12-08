import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/better-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password, username } = body;

    if (!email || !password) {
      return NextResponse.json(
        { error: "email_and_password_required" },
        { status: 400 },
      );
    }
    if (typeof password !== "string" || password.length < 6) {
      return NextResponse.json({ error: "password_too_short" }, { status: 400 });
    }

    const response = await auth.api.signUpEmail({
      body: {
        email,
        password,
        name: username || email.split("@")[0],
      },
      headers: Object.fromEntries(req.headers.entries()),
    } as any);

    const data = (await response.json()) as any;

    if (!data || !data.session) {
      const msg = data?.error?.message || "register_failed";
      if (String(msg).includes("already exists") ||
          String(msg).includes("zaten var")) {
        return NextResponse.json(
          { error: "email_already_exists" },
          { status: 409 },
        );
      }
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      user: data.session.user,
      session: data.session,
    });
  } catch (e: any) {
    console.error("[auth register]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
