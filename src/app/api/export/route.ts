import { NextResponse } from "next/server";
import { getAyarlar, listKayitlar } from "@/lib/data";
import { buildRapor, monthRange } from "@/lib/reports";
import { toISODate } from "@/lib/format";
import { buildExcel, raporBasligi } from "@/lib/excel";
import { korumalıOturum } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const kullanici = await korumalıOturum(request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const url = new URL(request.url);
  const tip = url.searchParams.get("tip") || "defter";
  const today = toISODate();
  const now = new Date();
  const month = monthRange(now.getFullYear(), now.getMonth() + 1);
  const baslangic = url.searchParams.get("baslangic") || (tip === "gunsonu" ? today : month.baslangic);
  const bitis = url.searchParams.get("bitis") || (tip === "gunsonu" ? today : month.bitis);
  const locale = url.searchParams.get("locale") || "tr";
  const currency = url.searchParams.get("currency") || "TRY";
  const giderDus = url.searchParams.get("giderDus") !== "false";

  const [kayitlar, ayarlar] = await Promise.all([listKayitlar(kullanici.id), getAyarlar(kullanici.id)]);
  const rapor = buildRapor(kayitlar, ayarlar, baslangic, bitis, { giderDus });
  const wb = buildExcel(tip, ayarlar, rapor, { locale, currency });
  const buf = await wb.xlsx.writeBuffer();
  const filename = `${raporBasligi(tip).replace(/ /g, "-")}-${baslangic}-${bitis}.xlsx`;
  return new NextResponse(Buffer.from(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
