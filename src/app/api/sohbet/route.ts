import { NextResponse } from "next/server";
import { getInitData, temizleSohbet } from "@/lib/data";
import { handleChat, handleFotoChat } from "@/lib/ai";
import { korumalıOturum } from "@/lib/auth";

export const dynamic = "force-dynamic";

const DOSYA_DESENI = /^data:(image\/(?:png|jpe?g|webp|gif|heic|heif)|application\/pdf|text\/(?:plain|csv));base64,/i;
const MAKS_DOSYA = 3;
const MAKS_DOSYA_UZUNLUK = 12_000_000; // ~9 MB ikili veri
const MAKS_TOPLAM_UZUNLUK = 18_000_000;

async function kullaniciIle(request: Request): Promise<string | null> {
  const kullanici = await korumalıOturum(request);
  return kullanici?.id ?? null;
}

export async function GET(request: Request) {
  const kullaniciId = await kullaniciIle(request);
  if (!kullaniciId) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  const data = await getInitData(kullaniciId);
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const kullaniciId = await kullaniciIle(request);
  if (!kullaniciId) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });

  let body: { message?: string; image?: string; file?: string; files?: unknown; locale?: string; currency?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Mesaj okunamadı" }, { status: 400 });
  }
  const message = String(body.message || "").trim();

  // Ekler: yeni istemci "files" dizisi gönderir; eski sürümler için "image"/"file" de kabul edilir.
  const ham: unknown[] = Array.isArray(body.files)
    ? body.files
    : [body.image, body.file].filter((v) => typeof v === "string" && v);
  const dosyalar = ham.filter((v): v is string => typeof v === "string" && v.length > 0);

  if (!message && dosyalar.length === 0) {
    return NextResponse.json({ error: "Mesaj veya dosya gerekli" }, { status: 400 });
  }
  if (dosyalar.length > MAKS_DOSYA) {
    return NextResponse.json({ error: `Tek mesajda en fazla ${MAKS_DOSYA} dosya gönderilebilir` }, { status: 413 });
  }
  let toplam = 0;
  for (const dosya of dosyalar) {
    if (!DOSYA_DESENI.test(dosya)) {
      return NextResponse.json({ error: "Geçersiz dosya biçimi (JPG/PNG/WEBP/PDF/TXT/CSV olmalı)" }, { status: 400 });
    }
    if (dosya.length > MAKS_DOSYA_UZUNLUK) {
      return NextResponse.json({ error: "Dosya çok büyük" }, { status: 413 });
    }
    toplam += dosya.length;
  }
  if (toplam > MAKS_TOPLAM_UZUNLUK) {
    return NextResponse.json({ error: "Dosyaların toplam boyutu çok büyük" }, { status: 413 });
  }

  if (dosyalar.length > 0) {
    const result = await handleFotoChat(dosyalar, message, { locale: "tr", kullaniciId });
    return NextResponse.json(result);
  }
  const locale = typeof body.locale === "string" ? body.locale : "tr";
  const currency = typeof body.currency === "string" ? body.currency : undefined;
  const result = await handleChat(message, { locale, currency, kullaniciId });
  return NextResponse.json(result);
}

// DELETE: sohbeti temizle (kayıtlara dokunmaz)
export async function DELETE(request: Request) {
  const kullaniciId = await kullaniciIle(request);
  if (!kullaniciId) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  await temizleSohbet(kullaniciId);
  const data = await getInitData(kullaniciId);
  return NextResponse.json({ ok: true, data });
}
