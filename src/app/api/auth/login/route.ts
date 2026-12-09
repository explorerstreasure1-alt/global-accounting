import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/better-auth";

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

    const response = await auth.api.signInEmail({
      body: { email, password },
      headers: Object.fromEntries(req.headers.entries()),
    } as any);

    // Better Auth bir Response döner; JSON'ı parse etmeliyiz
    const data = (await response.json()) as any;

    if (!data || !data.session) {
      return NextResponse.json(
        { error: "invalid_credentials" },
        { status: 401 },
      );
    }

    return NextResponse.json({
      ok: true,
      user: data.session.user,
      session: data.session,
    });
  } catch (e: any) {
    console.error("[auth login]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
