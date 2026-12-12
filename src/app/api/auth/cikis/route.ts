import { NextResponse } from "next/server";
import { cikisYap, sesyonCerezAyarla, sesyonTokenOku } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const token = sesyonTokenOku(request);
  await cikisYap(token);
  const res = NextResponse.json({ ok: true });
  sesyonCerezAyarla(null, res.headers);
  return res;
}
