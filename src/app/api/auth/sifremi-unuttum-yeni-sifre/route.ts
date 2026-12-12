import { NextResponse } from "next/server";
import { sifreHashle } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      eposta?: string;
      yeniSifre?: string;
      sifreTekrar?: string;
    };
    const { eposta, yeniSifre, sifreTekrar } = body;
    const e = String(eposta || "").trim().toLowerCase();
    const s1 = String(yeniSifre || "");
    const s2 = String(sifreTekrar || "");

    if (!e || !s1 || !s2) {
      return NextResponse.json({ error: "Tüm alanlar gerekli" }, { status: 400 });
    }
    if (s1 !== s2) {
      return NextResponse.json({ error: "Şifreler uyuşmuyor" }, { status: 400 });
    }
    if (s1.length < 8 || !/[A-Z]/.test(s1) || !/[a-z]/.test(s1) || !/\d/.test(s1)) {
      return NextResponse.json(
        { error: "Şifre en az 8 karakter, bir büyük harf, bir küçük harf ve bir rakam içermeli." },
        { status: 400 }
      );
    }

    const { promises: fs } = await import("node:fs");
    const { getDataDir } = await import("@/lib/file-store");
    try {
      const raw = await fs.readFile(`${getDataDir()}/kullanicilar.json`, "utf-8");
      const list: any[] = JSON.parse(raw);
      const idx = list.findIndex((x) => x.eposta === e);
      if (idx < 0) {
        return NextResponse.json({ error: "Kullanıcı bulunamadı." }, { status: 404 });
      }
      list[idx].sifreHash = sifreHashle(s1);
      await fs.writeFile(`${getDataDir()}/kullanicilar.json`, JSON.stringify(list, null, 2), "utf-8");
    } catch {
      return NextResponse.json({ error: "Şifre güncellenemedi." }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "İşlem başarısız oldu." }, { status: 500 });
  }
}
