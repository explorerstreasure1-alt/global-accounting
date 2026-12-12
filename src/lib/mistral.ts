import { defterPromptu, jsonCikar, kalemleriAyikla, type FotoOkumaSonuc } from "./foto-ortak";

/**
 * Mistral AI katmanı.
 * - Fotoğraf/görsel okuma (Pixtral vision + Mistral OCR yedeği)
 * - Araçsız sohbet/anlatım yedeği
 * Anahtar .env.local içindeki MISTRAL_API_KEY'den okunur; kodda anahtar tutulmaz.
 */

const MISTRAL_BASE = (process.env.MISTRAL_API_URL || "https://api.mistral.ai/v1").replace(/\/+$/, "");
const VISION_MODELLER = [
  process.env.MISTRAL_VISION_MODEL,
  "pixtral-large-latest",
  "pixtral-12b-2409",
  "mistral-small-latest",
].filter((m): m is string => Boolean(m && m.trim()));
const METIN_MODEL = (process.env.MISTRAL_MODEL || "mistral-small-latest").trim() || "mistral-small-latest";
const OCR_MODEL = (process.env.MISTRAL_OCR_MODEL || "mistral-ocr-latest").trim() || "mistral-ocr-latest";

export function mistralAnahtar(): string {
  return (process.env.MISTRAL_API_KEY || "").trim();
}

type Mesaj = { role: string; content: unknown };

async function mistralIstek(yol: string, body: unknown, zamanAsimiMs = 60_000): Promise<{ ok: boolean; status: number; json: unknown; text: string }> {
  const key = mistralAnahtar();
  if (!key) return { ok: false, status: 0, json: null, text: "MISTRAL_API_KEY tanımlı değil" };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), zamanAsimiMs);
  try {
    const res = await fetch(`${MISTRAL_BASE}${yol}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, json, text };
  } catch (err) {
    return { ok: false, status: 0, json: null, text: err instanceof Error ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}

function icerikMetni(icerik: unknown): string {
  if (typeof icerik === "string") return icerik;
  if (Array.isArray(icerik)) {
    return icerik
      .map((p) => (typeof p === "string" ? p : typeof (p as { text?: unknown })?.text === "string" ? String((p as { text: string }).text) : ""))
      .join("");
  }
  return "";
}

/** Görselleri Pixtral (vision) modeliyle okuyup yapılandırılmış kalemlere çevirir. */
async function visionIleOku(dosyalar: string[], bugun: string, isletme: string, model: string): Promise<FotoOkumaSonuc> {
  const icerik: Record<string, unknown>[] = [
    { type: "text", text: "Bu fotoğraflardaki defter işlemlerini oku ve istenen JSON'u ver." },
  ];
  for (const dosya of dosyalar) icerik.push({ type: "image_url", image_url: dosya });
  const mesajlar: Mesaj[] = [
    { role: "system", content: defterPromptu(bugun, isletme) },
    { role: "user", content: icerik },
  ];
  const res = await mistralIstek("/chat/completions", { model, temperature: 0.1, max_tokens: 3000, messages: mesajlar }, 45_000);
  if (!res.ok) {
    const ayrinti = (res.text || "").slice(0, 240);
    console.error(`[mistral] ${model} ${res.status}: ${ayrinti}`);
    if (res.status === 401) return { ok: false, error: "401" };
    if (res.status === 429) return { ok: false, error: "kota" };
    if (res.status === 0) return { ok: false, error: "ag" };
    return { ok: false, error: `model ${res.status}` };
  }
  const json = res.json as { choices?: { message?: { content?: unknown } }[] } | null;
  const metin = icerikMetni(json?.choices?.[0]?.message?.content);
  if (!metin.trim()) return { ok: false, error: "bos yanit" };
  const ayikla = kalemleriAyikla(jsonCikar(metin));
  if (ayikla.kalemler.length === 0 && !ayikla.okunamayan) {
    console.error(`[mistral] ${model} JSON çözülemedi: ${metin.slice(0, 200)}`);
    return { ok: false, error: "json" };
  }
  return { ok: true, kalemler: ayikla.kalemler, okunamayan: ayikla.okunamayan, model };
}

/** OCR yedeği: görselden metin çıkarır, sonra metni modele yapılandırtır. */
async function ocrIleOku(imageDataUrl: string, bugun: string, isletme: string): Promise<FotoOkumaSonuc> {
  const ocr = await mistralIstek(
    "/ocr",
    { model: OCR_MODEL, document: { type: "image_url", image_url: imageDataUrl }, include_image_base64: false },
    90_000,
  );
  if (!ocr.ok) {
    console.error(`[mistral] OCR ${ocr.status}: ${(ocr.text || "").slice(0, 240)}`);
    return { ok: false, error: ocr.status === 401 ? "401" : `ocr ${ocr.status}` };
  }
  const ocrJson = ocr.json as { pages?: { markdown?: string }[] } | null;
  const metin = (ocrJson?.pages ?? []).map((p) => p?.markdown ?? "").join("\n").trim();
  if (!metin) return { ok: false, error: "ocr bos" };

  const res = await mistralIstek(
    "/chat/completions",
    {
      model: METIN_MODEL,
      temperature: 0.1,
      max_tokens: 3000,
      messages: [
        { role: "system", content: defterPromptu(bugun, isletme) },
        { role: "user", content: `Defterden OCR ile çıkarılan metin:\n\n${metin.slice(0, 12_000)}\n\nBu metindeki işlemleri istenen JSON'a çevir.` },
      ],
    },
    60_000,
  );
  if (!res.ok) {
    console.error(`[mistral] OCR-metin ${res.status}: ${(res.text || "").slice(0, 240)}`);
    return { ok: false, error: res.status === 401 ? "401" : `metin ${res.status}` };
  }
  const json = res.json as { choices?: { message?: { content?: unknown } }[] } | null;
  const cevap = icerikMetni(json?.choices?.[0]?.message?.content);
  const ayikla = kalemleriAyikla(jsonCikar(cevap));
  return { ok: true, kalemler: ayikla.kalemler, okunamayan: ayikla.okunamayan, model: OCR_MODEL };
}

/**
 * Ekli dosyaları Mistral ile okur (yalnız görseller).
 * Önce vision modelleri denenir; tek görselde olmazsa Mistral OCR + metin modeli yedeği çalışır.
 */
export async function mistralDosyaOku(dosyalar: string[], opts: { bugun: string; isletme: string }): Promise<FotoOkumaSonuc> {
  const key = mistralAnahtar();
  if (!key) return { ok: false, error: "anahtar yok" };
  if (!Array.isArray(dosyalar) || dosyalar.length === 0) return { ok: false, error: "gecersiz goruntu" };
  if (dosyalar.length > 3) return { ok: false, error: "cok dosya" };
  let toplam = 0;
  for (const dosya of dosyalar) {
    // Mistral sohbet ucu PDF/metin dosyası kabul etmez; Gemini'ye bırakılır.
    if (!/^data:image\/(png|jpe?g|webp|gif|heic|heif);base64,/i.test(dosya)) {
      return { ok: false, error: "dosya-desteklenmiyor" };
    }
    toplam += dosya.length;
  }
  if (toplam > 18_000_000) return { ok: false, error: "cok buyuk" };

  let kimlikHatasi = false;
  let agHatasi = false;
  let sonHata = "bilinmeyen";
  for (const model of VISION_MODELLER) {
    const sonuc = await visionIleOku(dosyalar, opts.bugun, opts.isletme, model);
    if (sonuc.ok) return sonuc;
    if (sonuc.error === "401") {
      kimlikHatasi = true;
      break;
    }
    if (sonuc.error === "ag") {
      agHatasi = true;
      break;
    }
    sonHata = sonuc.error;
  }

  if (!kimlikHatasi && !agHatasi && dosyalar.length === 1) {
    const ocr = await ocrIleOku(dosyalar[0], opts.bugun, opts.isletme);
    if (ocr.ok) return ocr;
    if (ocr.error === "401") kimlikHatasi = true;
    else sonHata = ocr.error;
  }

  if (kimlikHatasi) return { ok: false, error: "401" };
  if (agHatasi) return { ok: false, error: "ag" };
  return { ok: false, error: sonHata };
}

/** Tek görsellik kısayol. */
export async function mistralFotoOku(imageDataUrl: string, opts: { bugun: string; isletme: string }): Promise<FotoOkumaSonuc> {
  return mistralDosyaOku([imageDataUrl], opts);
}

/** Araçsız sohbet/anlatım için Mistral metin yedeği (OpenAI uyumlu uç). */
export async function mistralChat(messages: Mesaj[], temperature = 0.7): Promise<string | null> {
  if (!mistralAnahtar()) return null;
  for (const model of [METIN_MODEL, "mistral-small-latest", "open-mistral-nemo"]) {
    const res = await mistralIstek("/chat/completions", { model, temperature, max_tokens: 1200, messages }, 45_000);
    if (!res.ok) {
      console.error(`[mistral] sohbet ${model} ${res.status}: ${(res.text || "").slice(0, 200)}`);
      if (res.status === 401) return null;
      continue;
    }
    const json = res.json as { choices?: { message?: { content?: unknown } }[] } | null;
    const metin = icerikMetni(json?.choices?.[0]?.message?.content).trim();
    if (metin) return metin;
  }
  return null;
}
