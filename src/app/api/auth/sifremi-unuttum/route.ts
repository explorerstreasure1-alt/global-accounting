import { NextResponse } from "next/server";
import { girisYap, sesyonCerezAyarla, mevcutKullanici } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { eposta?: string };
    const { eposta } = body;
    const e = String(eposta || "").trim().toLowerCase();
    if (!e) {
      return NextResponse.json({ error: "E-posta gerekli" }, { status: 400 });
    }

    // Kullanıcı var mı kontrol et (şifre karşılaştırması yapmadan)
    const kullanicilar = await mevcutKullaniciFromFile(e);
    if (!kullanicilar) {
      return NextResponse.json({ error: "Bu e-posta ile kayıtlı hesap bulunamadı." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, eposta: e });
  } catch {
    return NextResponse.json({ error: "İşlem başarısız oldu." }, { status: 500 });
  }
}

async function mevcutKullaniciFromFile(eposta: string): Promise<{ id: string; eposta: string } | null> {
  const { promises: fs } = await import("node:fs");
  const { getDataDir } = await import("@/lib/file-store");
  try {
    const raw = await fs.readFile(`${getDataDir()}/kullanicilar.json`, "utf-8");
    const list: any[] = JSON.parse(raw);
    return list.find((u) => u.eposta === eposta) || null;
  } catch {
    return null;
  }
}
