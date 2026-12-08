import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { hash } from "bcryptjs";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, newPassword } = body;

    if (!userId || !newPassword || newPassword.length < 6) {
      return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    }

    const passwordHash = await hash(newPassword, 12);

    await db!
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, userId));

    return NextResponse.json({
      ok: true,
      message: "Şifreniz başarıyla güncellendi.",
    });
  } catch (e: any) {
    console.error("[forgot-pin reset]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
