import { NextResponse } from "next/server";
import { mevcutKullanici } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const kullanici = await mevcutKullanici();
  if (!kullanici) {
    return NextResponse.json({ ok: false, kullanici: null }, { status: 401 });
  }
  return NextResponse.json({ ok: true, kullanici });
}
