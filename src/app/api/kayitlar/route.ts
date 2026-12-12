import { NextResponse } from "next/server";
import { createKayit, listKayitlar } from "@/lib/data";
import { korumalıOturum } from "@/lib/auth";
import { KATEGORILER, type Kategori, type OdemeTipi } from "@/lib/types";
import { toISODate } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const kullanici = await korumalıOturum(request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const kayitlar = await listKayitlar(kullanici.id);
  return NextResponse.json({ kayitlar });
}

export async function POST(request: Request) {
  const kullanici = await korumalıOturum(request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  const kategoriRaw = String(body.kategori || "Diğer");
  const kategori = (KATEGORILER as readonly string[]).includes(kategoriRaw)
    ? (kategoriRaw as Kategori)
    : "Diğer";
  const kayit = await createKayit(
    {
      tarih: String(body.tarih || toISODate()),
      aciklama: String(body.aciklama || ""),
      kategori,
      gelir: Number(body.gelir || 0),
      gider: Number(body.gider || 0),
      odemeTipi: body.odemeTipi === "Kart" ? "Kart" : body.odemeTipi === "Havale" ? ("Havale" as OdemeTipi) : ("Nakit" as OdemeTipi),
    },
    kullanici.id,
  );
  return NextResponse.json({ kayit });
}
