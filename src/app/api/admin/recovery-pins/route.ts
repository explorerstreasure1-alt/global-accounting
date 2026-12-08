import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminOturumGecerli } from "@/lib/admin-guv";
import { db } from "@/db";
import { users } from "@/db/schema";

export const dynamic = "force-dynamic";

const KORUNAN = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const store = await cookies();
    if (!adminOturumGecerli(store.get(ADMIN_COOKIE)?.value)) {
      return NextResponse.json({ error: "yetkisiz" }, { status: 401, headers: KORUNAN });
    }

    const rows = await db!
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(users.createdAt);

    return NextResponse.json({ ok: true, users: rows }, { headers: KORUNAN });
  } catch (e: any) {
    console.error("[admin recovery-pins]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
