import { NextResponse } from "next/server";
import { z } from "zod";
import { KATEGORILER, type Kategori, type KayitGirdi } from "@/lib/types";
import { resolveDb } from "@/lib/tenant";

export const dynamic = "force-dynamic";

const PatchSchema = z.object({
  tarih: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Geçersiz tarih (YYYY-MM-DD)").optional(),
  aciklama: z.string().max(500).optional(),
  kategori: z.string().max(50).optional(),
  gelir: z.number().min(0).max(1_000_000_000).optional(),
  gider: z.number().min(0).max(1_000_000_000).optional(),
  odemeTipi: z.enum(["Nakit", "Kart", "Havale"]).optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { db, gate } = await resolveDb();
  if (gate) return gate;
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
  }
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Geçersiz veri", details: parsed.error.flatten() }, { status: 400 });
  }
  const b = parsed.data;
  const patch: Partial<KayitGirdi> = {};
  if (typeof b.tarih === "string") patch.tarih = b.tarih;
  if (typeof b.aciklama === "string") patch.aciklama = b.aciklama.trim().slice(0, 500);
  if (typeof b.kategori === "string" && (KATEGORILER as readonly string[]).includes(b.kategori)) {
    patch.kategori = b.kategori as Kategori;
  }
  if (b.gelir != null) patch.gelir = Number(b.gelir);
  if (b.gider != null) patch.gider = Number(b.gider);
  if (b.odemeTipi === "Kart" || b.odemeTipi === "Nakit" || b.odemeTipi === "Havale") patch.odemeTipi = b.odemeTipi;
  const kayit = await db.updateKayit(id, patch);
  if (!kayit) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ kayit });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { db, gate } = await resolveDb();
  if (gate) return gate;
  const { id } = await params;
  const ok = await db.deleteKayit(id);
  if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
