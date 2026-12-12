import { NextResponse } from "next/server";
import { deleteGider, updateGider } from "@/lib/data";
import { korumalıOturum } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const kullanici = await korumalıOturum(request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const { id } = await params;
  const body = (await request.json()) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  if (body.tarih !== undefined) patch.tarih = String(body.tarih);
  if (body.aciklama !== undefined) patch.aciklama = String(body.aciklama);
  if (body.kategori !== undefined) patch.kategori = String(body.kategori ?? "").trim() || "Diğer";
  if (body.tutar !== undefined) patch.tutar = Number(body.tutar || 0);
  if (body.odemeTipi !== undefined) {
    patch.odemeTipi = body.odemeTipi === "Kart" ? "Kart" : body.odemeTipi === "Havale" ? "Havale" : "Nakit";
  }
  const gider = await updateGider(id, patch as any, kullanici.id);
  if (!gider) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ gider });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const kullanici = await korumalıOturum(_request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const { id } = await params;
  const ok = await deleteGider(id, kullanici.id);
  if (!ok) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
