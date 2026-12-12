import { NextResponse } from "next/server";
import { korumalıOturum } from "@/lib/auth";
import { getHizmetler, saveHizmetler } from "@/lib/data";

type Hizmet = {
  id: string;
  ad: string;
  fiyat: number;
  olusturmaZamani: string;
};

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const kullanici = await korumalıOturum(request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const hizmetler = await getHizmetler(kullanici.id);
  return NextResponse.json({ hizmetler });
}

export async function POST(request: Request) {
  const kullanici = await korumalıOturum(request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const body = (await request.json()) as { ad: string; fiyat: number };
  const hizmetler = await saveHizmetler(
    [...(await getHizmetler(kullanici.id)), { id: crypto.randomUUID(), ad: body.ad.trim(), fiyat: Math.max(0, body.fiyat || 0) }],
    kullanici.id,
  );
  return NextResponse.json({ hizmet: hizmetler[hizmetler.length - 1] });
}

export async function DELETE(request: Request) {
  const kullanici = await korumalıOturum(request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const id = new URL(request.url).pathname.split("/").pop();
  if (!id) return NextResponse.json({ error: "ID eksik" }, { status: 400 });
  const list = await getHizmetler(kullanici.id);
  const yeni = list.filter((h) => h.id !== id);
  await saveHizmetler(yeni, kullanici.id);
  return NextResponse.json({ ok: true });
}
