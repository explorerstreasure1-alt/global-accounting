import { NextResponse } from "next/server";
import { kayitOl } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { eposta?: string; sifre?: string; adSoyad?: string };
    const { eposta, sifre, adSoyad } = body;
    const sonuc = await kayitOl(eposta ?? "", sifre ?? "", adSoyad);
    if (!sonuc.ok) {
      return NextResponse.json({ error: sonuc.hata }, { status: 400 });
    }
    return NextResponse.json({ ok: true, kullanici: sonuc.kullanici });
  } catch (err) {
    return NextResponse.json({ error: "Kayıt işlemi başarısız oldu." }, { status: 500 });
  }
}
