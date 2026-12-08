import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { userId } = await req.json().catch(() => ({}));
    if (!userId) {
      return NextResponse.json({ error: "user-id-required" }, { status: 400 });
    }

    const user = await db!.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user[0]) {
      return NextResponse.json({ error: "user-not-found" }, { status: 404 });
    }

    await db!
      .update(users)
      .set({ plan: "free", subscription_status: "canceled", updatedAt: new Date() })
      .where(eq(users.id, userId));

    return NextResponse.json({ ok: true, canceled: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "cancel-failed" }, { status: 500 });
  }
}
