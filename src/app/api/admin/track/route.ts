import { NextResponse } from "next/server";
import { ulkeTespit, ipTespit, cihazTespit } from "@/lib/ulke";
import { takipKaydet } from "@/lib/site-takip";
import { getAuthUser } from "@/lib/auth";

/**
 * Halka açık takip ucu: SiteTakip bileşeni sayfa açılışını, giriş ekranı
 * başarılı oturumu buraya bildirir. Kendi JWT auth sistemimizle çalışır.
 * Hatalar bile 200 döner — takip hiçbir zaman kullanıcıyı bozmasın.
 */
export const dynamic = "force-dynamic";

const PENCERE_MS = 60_000;
const PENCERE_AZAMI = 120;
const pencereler = new Map<string, { adet: number; baslangic: number }>();

function hizSiniri(anahtar: string): boolean {
  const simdi = Date.now();
  const k = pencereler.get(anahtar);
  if (!k || simdi - k.baslangic > PENCERE_MS) {
    if (pencereler.size > 5000) pencereler.clear();
    pencereler.set(anahtar, { adet: 1, baslangic: simdi });
    return true;
  }
  k.adet++;
  return k.adet <= PENCERE_AZAMI;
}

export async function POST(request: Request) {
  const ip = ipTespit(request);
  if (!hizSiniri(ip || "bilinmeyen")) {
    return NextResponse.json({ ok: true, atlandi: true });
  }

  let body: { olay?: string; kaynak?: string; yol?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    /* gövdesiz de olur */
  }
  const olay = body.olay === "giris" ? "giris" : "ziyaret";

  // Kimlik: JWT çerezinden çöz.
  const kimlik = await getAuthUser();
  const email = kimlik?.email ?? null;

  // Doğrulanmamış giriş bildirimi kaydedilmez.
  if (olay === "giris" && !kimlik) {
    return NextResponse.json({ ok: true, atlandi: true });
  }

  const kaynak = olay === "giris" && kimlik ? (body.kaynak || "parola") : "";

  try {
    const ulke = await ulkeTespit(request);
    const cihaz = cihazTespit(request);
    void takipKaydet({
      olay,
      kaynak,
      email: email ?? "",
      ulke,
      ip: ip ?? "",
      cihaz,
      yol: body.yol || "/",
    });
  } catch {
    /* takip hatası asıl işlemi bozmasın */
  }

  return NextResponse.json({ ok: true });
}
