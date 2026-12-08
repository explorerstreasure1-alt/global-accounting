import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db!
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        recoveryPin: users.recoveryPin,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(users.createdAt);

    return NextResponse.json({ ok: true, pins: rows });
  } catch (e: any) {
    console.error("[admin recovery-pins]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
