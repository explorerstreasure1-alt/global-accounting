import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { createHmac } from "crypto";

export const dynamic = "force-dynamic";

function verifySignature(secret: string, payload: string, signature: string): boolean {
  const expected = createHmac("sha256", secret).update(payload).digest("hex");
  return expected === signature;
}

export async function POST(req: NextRequest) {
  const secret = process.env.POLAR_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "webhook-secret-missing" }, { status: 500 });
  }

  const payload = await req.text();
  const signature = req.headers.get("polar-webhook-signature") || req.headers.get("polar-signature") || "";

  if (!verifySignature(secret, payload, signature)) {
    return NextResponse.json({ error: "invalid-signature" }, { status: 401 });
  }

  let body: any;
  try {
    body = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: "invalid-json" }, { status: 400 });
  }

  const eventType = body?.type || body?.event_type || "unknown";
  const data = body?.data || body;
  const customerId = data?.customer_id;
  const status = data?.status || data?.subscription_status;
  const endsAt = data?.current_period_end || data?.ends_at;
  const userEmail = data?.customer_email || data?.email;

  if (!customerId && !userEmail) {
    return NextResponse.json({ ok: true, skipped: "no-identifier" });
  }

  try {
    let user = null;
    if (userEmail) {
      const found = await db!.select().from(users).where(eq(users.email, userEmail.toLowerCase())).limit(1);
      user = found[0];
    }

    if (user && status) {
      const updateData: Record<string, unknown> = {};
      if (status === "active" || status === "trialing") {
        updateData.plan = "pro";
        updateData.subscription_status = status;
        if (endsAt) updateData.subscription_ends_at = new Date(endsAt);
      } else if (status === "canceled" || status === "expired") {
        updateData.plan = "free";
        updateData.subscription_status = status;
        if (endsAt) updateData.subscription_ends_at = new Date(endsAt);
      }
      await db!.update(users).set(updateData).where(eq(users.id, user.id));
    }

    return NextResponse.json({ ok: true, event: eventType });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "webhook-error" }, { status: 500 });
  }
}
