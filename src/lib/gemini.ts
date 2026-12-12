import {
  base64Metin,
  defterPromptu,
  jsonCikar,
  kalemleriAyikla,
  metinDosyasi,
  veriAdresiniAyir,
  type FotoOkumaSonuc,
} from "./foto-ortak";

/**
 * Google Gemini katmanı (Generative Language API).
 * - Fotoğraftan defter okuma: ana sağlayıcı (vision + JSON modu)
 * - Araçsız sohbet/anlatım yedeği
 * Anahtar .env.local içindeki GEMINI_API_KEY'den okunur; kodda anahtar tutulmaz.
 */

const GEMINI_BASE = (process.env.GEMINI_API_URL || "https://generativelanguage.googleapis.com/v1beta").replace(/\/+$/, "");
const GORUNTU_MODELLERI = [
  process.env.GEMINI_VISION_MODEL,
  "gemini-2.5-flash",
  "gemini-flash-latest",
  "gemini-2.5-flash-lite",
].filter((m): m is string => Boolean(m && m.trim()));
const METIN_MODEL = (process.env.GEMINI_MODEL || "gemini-2.5-flash").trim() || "gemini-2.5-flash";

export function geminiAnahtar(): string {
  return (process.env.GEMINI_API_KEY || "").trim();
}

type GeminiCevap = {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
  error?: { code?: number; message?: string; status?: string };
};

async function geminiIstek(
  model: string,
  body: unknown,
  zamanAsimiMs = 60_000,
): Promise<{ ok: boolean; status: number; json: GeminiCevap | null; text: string }> {
  const key = geminiAnahtar();
  if (!key) return { ok: false, status: 0, json: null, text: "GEMINI_API_KEY tanımlı değil" };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), zamanAsimiMs);
  try {
    const res = await fetch(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: GeminiCevap | null = null;
    try {
      json = JSON.parse(text) as GeminiCevap;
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

/** HTTP hatasını uygulamanın anladığı kısa koda çevirir. */
function hataKodu(res: { status: number; text: string }): string {
  if (res.status === 0) return "ag";
  if (res.status === 429) return "kota";
  const mesaj = (res.text || "").toLowerCase();
  if (res.status === 401) return "401";
  // 403 bazen "API key not valid" bazen model/kota izni olabilir; anahtar hatasını ayır.
  if (res.status === 403 && /api key|credential|permission.*key|key.*invalid/.test(mesaj)) return "401";
  return `model ${res.status}`;
}

function cevapMetni(json: GeminiCevap | null): string {
  const parcalar = json?.candidates?.[0]?.content?.parts ?? [];
  return parcalar.map((p) => (typeof p?.text === "string" ? p.text : "")).join("").trim();
}

/** Tek bir modelle ekli dosyaları okuyup JSON kalemlere çevirir. */
async function dosyaDene(dosyalar: string[], bugun: string, isletme: string, model: string): Promise<FotoOkumaSonuc> {
  const parcalar: Record<string, unknown>[] = [
    {
      text:
        dosyalar.length > 1
          ? "Ekli dosyalardaki (birden fazla sayfa/fiş olabilir) defter işlemlerini oku, hepsini birden işle ve aynı işlemi iki kez yazma. İstenen JSON'u ver."
          : "Ekli dosyadaki defter işlemlerini oku ve istenen JSON'u ver.",
    },
  ];

  for (const dosya of dosyalar) {
    const veri = veriAdresiniAyir(dosya);
    if (!veri) return { ok: false, error: "gecersiz goruntu" };
    if (metinDosyasi(veri.mimeType)) {
      const metin = base64Metin(veri.data).slice(0, 100_000).trim();
      if (metin) parcalar.push({ text: `Dosyadan okunan metin:\n${metin}` });
    } else {
      // Görsel ve PDF'ler Gemini'a doğrudan verilir (PDF sayfalarını kendisi okur).
      parcalar.push({ inline_data: { mime_type: veri.mimeType, data: veri.data } });
    }
  }

  const govde = {
    system_instruction: { parts: [{ text: defterPromptu(bugun, isletme) }] },
    contents: [{ role: "user", parts: parcalar }],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 8192,
      responseMimeType: "application/json",
    },
  };

  let res = await geminiIstek(model, govde, 60_000);
  // Ücretsiz katmanda dakikalık kota dolabilir: kısa bir bekleyişle bir kez daha dene.
  if (res.status === 429 || res.status === 503) {
    await new Promise((r) => setTimeout(r, 2500));
    res = await geminiIstek(model, govde, 60_000);
  }

  if (!res.ok) {
    console.error(`[gemini] ${model} ${res.status}: ${(res.text || "").slice(0, 240)}`);
    return { ok: false, error: hataKodu(res) };
  }

  if (res.json?.promptFeedback?.blockReason) {
    console.error(`[gemini] ${model} engellendi: ${res.json.promptFeedback.blockReason}`);
    return { ok: false, error: "engel" };
  }

  const metin = cevapMetni(res.json);
  if (!metin) {
    console.error(`[gemini] ${model} boş yanıt (${res.json?.candidates?.[0]?.finishReason ?? "?"})`);
    return { ok: false, error: "bos yanit" };
  }

  const ayikla = kalemleriAyikla(jsonCikar(metin));
  if (ayikla.kalemler.length === 0 && !ayikla.okunamayan) {
    console.error(`[gemini] ${model} JSON çözülemedi: ${metin.slice(0, 200)}`);
    return { ok: false, error: "json" };
  }
  return { ok: true, kalemler: ayikla.kalemler, okunamayan: ayikla.okunamayan, model };
}

/**
 * Ekli dosyaları (defter fotoğrafı, fiş görseli, PDF fatura, CSV/metin) Gemini ile okur.
 * Model sırayla denenir; geçersiz anahtar veya ağ hatasında zincir erken kesilir.
 */
export async function geminiDosyaOku(dosyalar: string[], opts: { bugun: string; isletme: string }): Promise<FotoOkumaSonuc> {
  if (!geminiAnahtar()) return { ok: false, error: "anahtar yok" };
  if (!Array.isArray(dosyalar) || dosyalar.length === 0) return { ok: false, error: "gecersiz goruntu" };
  if (dosyalar.length > 3) return { ok: false, error: "cok dosya" };
  let toplam = 0;
  for (const d of dosyalar) {
    const veri = veriAdresiniAyir(d);
    if (!veri) return { ok: false, error: "gecersiz goruntu" };
    toplam += d.length;
  }
  if (toplam > 18_000_000) return { ok: false, error: "cok buyuk" };

  let sonHata = "bilinmeyen";
  for (const model of GORUNTU_MODELLERI) {
    const sonuc = await dosyaDene(dosyalar, opts.bugun, opts.isletme, model);
    if (sonuc.ok) return sonuc;
    sonHata = sonuc.error;
    if (sonuc.error === "401" || sonuc.error === "ag") break;
  }
  return { ok: false, error: sonHata };
}

/** Tek dosyalık kısayol (fotoğraf akışı). */
export async function geminiFotoOku(imageDataUrl: string, opts: { bugun: string; isletme: string }): Promise<FotoOkumaSonuc> {
  return geminiDosyaOku([imageDataUrl], opts);
}

/** Araçsız sohbet/anlatım için Gemini metin yedeği. */
export async function geminiChat(messages: { role: string; content: unknown }[], temperature = 0.7): Promise<string | null> {
  if (!geminiAnahtar()) return null;
  const sistem = messages
    .filter((m) => m.role === "system")
    .map((m) => (typeof m.content === "string" ? m.content : ""))
    .join("\n")
    .trim();
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: typeof m.content === "string" ? m.content : "" }],
    }))
    .filter((c) => c.parts[0].text.trim());
  if (!contents.length) return null;

  const govde: Record<string, unknown> = {
    contents,
    generationConfig: { temperature, maxOutputTokens: 1200 },
  };
  if (sistem) govde.system_instruction = { parts: [{ text: sistem }] };

  for (const model of [METIN_MODEL, "gemini-2.5-flash", "gemini-2.5-flash-lite"]) {
    const res = await geminiIstek(model, govde, 45_000);
    if (!res.ok) {
      console.error(`[gemini] sohbet ${model} ${res.status}: ${(res.text || "").slice(0, 200)}`);
      if (res.status === 401 || res.status === 403) return null;
      if (res.status === 429) return null;
      continue;
    }
    const metin = cevapMetni(res.json);
    if (metin) return metin;
  }
  return null;
}
