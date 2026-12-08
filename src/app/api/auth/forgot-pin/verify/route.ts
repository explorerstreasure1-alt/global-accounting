import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

// Basit bellek içi yanlış deneme sayacı (IP + email bazlı)
const yanlisSayac = new Map<string, { n: number; t: number }>();
const MAX_DENEME = 3;
const PENCERE = 60_000; // 1 dakika

function denemeKontrol(anahtar: string): { ok: boolean; kalan?: number } {
  const now = Date.now();
  const v = yanlisSayac.get(anahtar);
  if (!v || now - v.t > PENCERE) {
    yanlisSayac.set(anahtar, { n: 1, t: now });
    return { ok: true };
  }
  if (v.n >= MAX_DENEME) {
    return { ok: false, kalan: Math.ceil((v.t + PENCERE - now) / 1000) };
  }
  v.n += 1;
  return { ok: v.n < MAX_DENEME };
}

const ILETISIM = {
  whatsapp: "+905522678192",
  email: "tanergulbass5@gmail.com",
  mesaj:
    "3 kez yanlış girdiğiniz için şifre yenileme kilitlendi. Lütfen yöneticiyle iletişime geçin: WhatsApp +905522678192 veya E-posta tanergulbass5@gmail.com",
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, anneAdi, telefon, gizliNesne, pinKodu } = body;

    if (!email || !anneAdi || !telefon || !gizliNesne || !pinKodu) {
      return NextResponse.json(
        { error: "all_fields_required" },
        { status: 400 },
      );
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const anahtar = `${ip}:${email.toLowerCase()}`;

    const kontrol = denemeKontrol(anahtar);
    if (!kontrol.ok) {
      return NextResponse.json(
        {
          error: "cok_fazla_yanlis",
          message: ILETISIM.mesaj,
          whatsapp: ILETISIM.whatsapp,
          email: ILETISIM.email,
          kilit_saniye: kontrol.kalan,
        },
        { status: 429 },
      );
    }

    const user = await db!
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    if (user.length === 0) {
      return NextResponse.json({ error: "user_not_found" }, { status: 404 });
    }

    const u = user[0];

    // Anne adı ilk 3 harf (büyük harf, boşluk yok)
    const anneAdiMatch =
      String(u.anneAdi ?? "").trim().toUpperCase().slice(0, 3) ===
      String(anneAdi).trim().toUpperCase().slice(0, 3);

    // Telefon son 4 hane
    const telefonMatch =
      String(u.telefon ?? "").trim().slice(-4) ===
      String(telefon).trim().slice(-4);

    // Gizli nesne tam eşleşme
    const gizliNesneMatch =
      String(u.gizliNesne ?? "").trim() === String(gizliNesne).trim();

    // 6 haneli PIN tam eşleşme
    const pinMatch =
      String(u.pinKodu ?? "").trim() === String(pinKodu).trim();

    if (!(anneAdiMatch && telefonMatch && gizliNesneMatch && pinMatch)) {
      return NextResponse.json(
        {
          error: "invalid_verification",
          message:
            "Bilgileriniz eşleşmedi. Kalan deneme hakkınız için tekrar deneyiniz. 3 kez yanlışsa yöneticiyle iletişime geçin.",
          whatsapp: ILETISIM.whatsapp,
          email: ILETISIM.email,
        },
        { status: 401 },
      );
    }

    // Başarılıysa sayacı sıfırla
    yanlisSayac.delete(anahtar);

    return NextResponse.json({
      ok: true,
      message: "Doğrulama başarılı. Yeni şifre girin.",
      userId: u.id,
    });
  } catch (e: any) {
    console.error("[forgot-pin verify]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
