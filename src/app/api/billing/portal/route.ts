import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const res = await fetch("https://api.polar.sh/v1/customers/portal", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.POLAR_ACCESS_TOKEN}`,
      },
      body: JSON.stringify({
        organization_id: process.env.POLAR_ORGANIZATION_ID,
        return_url: `${process.env.NEXTAUTH_URL || "http://localhost:3001"}/app?portal=success`,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json({ error: `portal-failed: ${res.status}` }, { status: 502 });
    }

    const json = await res.json() as { url?: string };
    if (!json?.url) {
      return NextResponse.json({ error: "portal-url-missing" }, { status: 502 });
    }

    return NextResponse.json({ url: json.url });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "portal-failed" }, { status: 500 });
  }
}
