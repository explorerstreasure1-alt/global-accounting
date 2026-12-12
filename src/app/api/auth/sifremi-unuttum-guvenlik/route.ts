import { NextResponse } from "next/server";
import { girisYap, sesyonCerezAyarla } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      eposta?: string;
      anneAdiIlkUc?: string;
      telefonSonDort?: string;
      gizliNesne?: string;
    };
    const { eposta, anneAdiIlkUc, telefonSonDort, gizliNesne } = body;
    const e = String(eposta || "").trim().toLowerCase();
    if (!e || !anneAdiIlkUc || !telefonSonDort || !gizliNesne) {
      return NextResponse.json({ error: "Tüm alanlar gerekli" }, { status: 400 });
    }

    const { promises: fs } = await import("node:fs");
    const { getDataDir } = await import("@/lib/file-store");
    try {
      const raw = await fs.readFile(`${getDataDir()}/kullanicilar.json`, "utf-8");
      const list: any[] = JSON.parse(raw);
      const u = list.find(
        (x) =>
          x.eposta === e &&
          String(x.adSoyad || "").toLowerCase().startsWith(anneAdiIlkUc.toLowerCase()) &&
          String(x.telefon || "").endsWith(telefonSonDort) &&
          String(x.gizliNesne || "") === gizliNesne
      );
      if (!u) {
        return NextResponse.json({ error: "Güvenlik bilgileri uyuşmuyor." }, { status: 401 });
      }
    } catch {
      return NextResponse.json({ error: "Kullanıcı verisi okunamadı." }, { status: 500 });
    }

    return NextResponse.json({ ok: true, eposta: e });
  } catch {
    return NextResponse.json({ error: "İşlem başarısız oldu." }, { status: 500 });
  }
}
