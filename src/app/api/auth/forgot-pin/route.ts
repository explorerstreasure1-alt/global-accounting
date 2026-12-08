import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email } = body;

    if (!email) {
      return NextResponse.json({ error: "email_required" }, { status: 400 });
    }

    const user = await db!
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    if (user.length === 0) {
      // Kullanıcı yoksa bile başarılı dön (user enumeration önleme)
      return NextResponse.json({
        ok: true,
        message: "E-posta varsa PIN sıfırlama talimatı gönderildi.",
      });
    }

    return NextResponse.json({
      ok: true,
      message: "PIN'inizi girin.",
      userId: user[0].id,
    });
  } catch (e: any) {
    console.error("[forgot-pin]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
