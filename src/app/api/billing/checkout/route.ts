import { NextResponse, type NextRequest } from "next/server";
import { POLAR_PLANS, isBillingConfigured } from "@/lib/polar";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!isBillingConfigured()) {
    return NextResponse.json(
      { error: "billing-not-configured" },
      { status: 500 }
    );
  }

  try {
    const { email, userId, country } = await req.json().catch(() => ({}));
    const plan = POLAR_PLANS[country === "TR" ? "TR" : country === "NG" ? "NG" : "GLOBAL"];
    const productId = plan.productId;

    if (!productId) {
      return NextResponse.json({ error: "no-product-for-country" }, { status: 500 });
    }

    const res = await fetch("https://api.polar.sh/v1/checkout-sessions", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.POLAR_ACCESS_TOKEN}`,
      },
      body: JSON.stringify({
        product_id: productId,
        organization_id: process.env.POLAR_ORGANIZATION_ID,
        customer_email: email || undefined,
        metadata: userId ? { user_id: String(userId) } : undefined,
        success_url: `${process.env.NEXTAUTH_URL || "http://localhost:3001"}/app?payment=success`,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json({ error: `polar-checkout-failed: ${res.status} ${text.slice(0, 200)}` }, { status: 502 });
    }

    const json = await res.json() as { url?: string };
    const url = json?.url;
    if (!url) {
      return NextResponse.json({ error: "checkout-url-missing" }, { status: 502 });
    }

    return NextResponse.json({ url });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "checkout-failed" }, { status: 500 });
  }
}
