import { NextResponse } from "next/server";
import { getAyarlar, updateAyarlar } from "@/lib/data";
import { korumalıOturum } from "@/lib/auth";
import type { Ayarlar } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const kullanici = await korumalıOturum(request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const ayarlar = await getAyarlar(kullanici.id);
  return NextResponse.json({ ayarlar });
}

export async function PUT(request: Request) {
  const kullanici = await korumalıOturum(request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const body = (await request.json()) as Partial<Ayarlar>;
  const ayarlar = await updateAyarlar(body, kullanici.id);
  return NextResponse.json({ ayarlar });
}
