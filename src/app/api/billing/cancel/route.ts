import { NextResponse } from "next/server";
import { resolveDb } from "@/lib/tenant";
import { cancelPolarSubscription } from "@/lib/billing";
import { updateSubscription } from "@/lib/subscription-store";

export const dynamic = "force-dynamic";

export async function POST() {
  const { db, subscription, gate } = await resolveDb();
  if (gate) return gate;

  const subId = subscription.polarSubscriptionId;
  if (!subId) {
    return NextResponse.json({ error: "no-subscription" }, { status: 404 });
  }

  let info = null;
  try {
    info = await cancelPolarSubscription(subId);
  } catch (e: any) {
    const message = (e as Error)?.message || "cancel failed";
    if (message.includes("billing-not-configured")) {
      // Polar yapılandırılmamışsa yerel olarak iptal et
      await updateSubscription(subscription.userId, { status: "cancelled" });
      return NextResponse.json({ ok: true, cancelled: true, endsAt: null, local: true });
    }
    return NextResponse.json({ error: message }, { status: 502 });
  }

  await updateSubscription(subscription.userId, {
    status: "cancelled",
    subscriptionEndsAt: info?.endsAt ?? null,
  });

  return NextResponse.json({
    ok: true,
    cancelled: true,
    endsAt: info?.endsAt ?? null,
  });
}
