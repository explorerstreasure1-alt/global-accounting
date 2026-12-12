import { NextResponse } from "next/server";
import { girisYap, sesyonCerezAyarla } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { eposta?: string; sifre?: string };
    const { eposta, sifre } = body;
    const sonuc = await girisYap(eposta ?? "", sifre ?? "");
    if (!sonuc.ok) {
      return NextResponse.json({ error: sonuc.hata }, { status: 401 });
    }
    const res = NextResponse.json({ ok: true, kullanici: sonuc.kullanici });
    sesyonCerezAyarla(sonuc.token, res.headers);
    return res;
  } catch {
    return NextResponse.json({ error: "Giriş işlemi başarısız oldu." }, { status: 500 });
  }
}
