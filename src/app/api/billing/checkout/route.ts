import { createPolarCheckoutSession } from "@/lib/billing";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { email, userId, country, successUrl } = await req.json().catch(() => ({}));
    const url = await createPolarCheckoutSession({ email, userId, country, successUrl });
    return Response.json({ url });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "checkout failed";
    console.error("[checkout]", msg);
    return Response.json({ error: msg }, { status: 400 });
  }
}