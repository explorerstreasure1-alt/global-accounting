import { NextResponse } from "next/server";
import { createGider, listGiderler } from "@/lib/data";
import { korumalıOturum } from "@/lib/auth";
import type { OdemeTipi } from "@/lib/types";
import { toISODate } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const kullanici = await korumalıOturum(request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const giderler = await listGiderler(kullanici.id);
  return NextResponse.json({ giderler });
}

export async function POST(request: Request) {
  const kullanici = await korumalıOturum(request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  const kategori = String(body.kategori ?? "").trim() || "Diğer";
  const gider = await createGider(
    {
      tarih: String(body.tarih || toISODate()),
      aciklama: String(body.aciklama || ""),
      kategori,
      tutar: Number(body.tutar || 0),
      odemeTipi: body.odemeTipi === "Kart" ? "Kart" : body.odemeTipi === "Havale" ? ("Havale" as OdemeTipi) : ("Nakit" as OdemeTipi),
    },
    kullanici.id,
  );
  return NextResponse.json({ gider });
}
