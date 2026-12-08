import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, secretObject, phoneLast4, secretAnswer, recoveryPin } = body;

    if (!email || !secretObject || !phoneLast4 || !secretAnswer || !recoveryPin) {
      return NextResponse.json(
        { error: "all_fields_required" },
        { status: 400 },
      );
    }

    const user = await db!
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    if (user.length === 0) {
      return NextResponse.json({ error: "user_not_found" }, { status: 404 });
    }

    const u = user[0];

    // 4 bilgiyi karşılaştır
    const match =
      String(u.secretAnswer ?? "").trim().toLowerCase() ===
        String(secretAnswer).trim().toLowerCase() &&
      String(u.phoneLast4 ?? "").trim() === String(phoneLast4).trim() &&
      String(u.secretObject ?? "").trim().toLowerCase() ===
        String(secretObject).trim().toLowerCase() &&
      String(u.recoveryPin ?? "").trim() === String(recoveryPin).trim();

    if (!match) {
      return NextResponse.json(
        { error: "invalid_verification" },
        { status: 401 },
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Doğrulama başarılı. Yeni şifre girin.",
      userId: u.id,
    });
  } catch (e: any) {
    console.error("[forgot-pin verify]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
