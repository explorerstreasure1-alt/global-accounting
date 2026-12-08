import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/better-auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

function generatePin(): string {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

async function generateUniquePin(): Promise<string> {
  let pin = generatePin();
  let attempts = 0;
  while (attempts < 10) {
    const existing = await db!
      .select({ id: users.id })
      .from(users)
      .where(eq(users.recoveryPin, pin))
      .limit(1);
    if (!existing.length) return pin;
    pin = generatePin();
    attempts += 1;
  }
  return pin;
}

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password, username, secretObject, phoneLast4, secretAnswer } = body;

    if (!email || !password) {
      return NextResponse.json(
        { error: "email_and_password_required" },
        { status: 400 },
      );
    }
    if (typeof password !== "string" || password.length < 6) {
      return NextResponse.json({ error: "password_too_short" }, { status: 400 });
    }
    if (password !== body.confirmPassword) {
      return NextResponse.json({ error: "passwords_do_not_match" }, { status: 400 });
    }
    if (password.includes(" ")) {
      return NextResponse.json({ error: "password_no_spaces" }, { status: 400 });
    }
    if (!secretObject || !phoneLast4 || !secretAnswer) {
      return NextResponse.json(
        { error: "security_info_required" },
        { status: 400 },
      );
    }

    const signUpResponse = await auth.api.signUpEmail({
      body: {
        email,
        password,
        name: username || email.split("@")[0],
      },
      headers: Object.fromEntries(req.headers.entries()),
    } as any);

    const signUpData = (await signUpResponse.json()) as any;
    if (!signUpData || !signUpData.user) {
      return NextResponse.json({ error: "register_failed" }, { status: 400 });
    }

    const userId = signUpData.user.id;
    const recoveryPin = await generateUniquePin();

    await db!
      .update(users)
      .set({
        secretObject: String(secretObject).trim().slice(0, 100),
        phoneLast4: String(phoneLast4).trim().slice(0, 4),
        secretAnswer: String(secretAnswer).trim().toUpperCase().slice(0, 3),
        recoveryPin,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));

    return NextResponse.json({
      ok: true,
      user: signUpData.user,
      session: signUpData.session,
      recoveryPin,
      warning:
        "BU PIN'I KOPYALAYIN, KİMSEYLE PAYLAŞMAYIN. Pinizi kaydetmezseniz veya unutursanız hesabınız kurtarılamaz ve yönetici ile iletişime geçmeniz gerekecek.",
    });
  } catch (e: any) {
    console.error("[auth register]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
