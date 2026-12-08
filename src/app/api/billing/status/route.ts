import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { POLAR_PLANS } from "@/lib/polar";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    plan: (session.user as any)?.plan || "free",
    status: (session.user as any)?.subscription_status || "active",
    endsAt: (session.user as any)?.subscription_ends_at || null,
    configured: true,
  });
}
