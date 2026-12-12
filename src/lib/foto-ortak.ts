import { KATEGORILER } from "./types";

/**
 * Fotoğraftan defter okuma için sağlayıcıdan bağımsız ortak katman.
 * Aynı istem (prompt) ve aynı JSON ayrıştırma hem Gemini hem Mistral için kullanılır;
 * böylece iki model de aynı biçimde kayıt üretir.
 */

export type FotoKalem = {
  tarih?: string | null;
  aciklama?: string | null;
  tur?: string | null;
  tutar?: string | number | null;
  odemeTipi?: string | null;
  kategori?: string | null;
};

export type FotoOkumaSonuc =
  | { ok: true; kalemler: FotoKalem[]; okunamayan: string; model: string }
  | { ok: false; error: string };

/** Modelin döndürdüğü metinden ilk JSON nesnesini çıkarır. */
export function jsonCikar(metin: string): Record<string, unknown> | null {
  const temiz = metin.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
  const bas = temiz.indexOf("{");
  const son = temiz.lastIndexOf("}");
  if (bas < 0 || son <= bas) return null;
  const aday = temiz.slice(bas, son + 1);
  try {
    const j = JSON.parse(aday) as unknown;
    return j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Modelin JSON'unu { kalemler, okunamayan } biçimine indirger. */
export function kalemleriAyikla(json: Record<string, unknown> | null): { kalemler: FotoKalem[]; okunamayan: string } {
  if (!json) return { kalemler: [], okunamayan: "" };
  const ham = Array.isArray(json.kayitlar) ? json.kayitlar : Array.isArray(json.items) ? json.items : [];
  const kalemler: FotoKalem[] = [];
  for (const satir of ham) {
    if (!satir || typeof satir !== "object") continue;
    const s = satir as Record<string, unknown>;
    kalemler.push({
      tarih: typeof s.tarih === "string" ? s.tarih : s.tarih == null ? null : String(s.tarih),
      aciklama: typeof s.aciklama === "string" ? s.aciklama : s.aciklama == null ? "" : String(s.aciklama),
      tur: typeof s.tur === "string" ? s.tur : s.tur == null ? "" : String(s.tur),
      tutar: typeof s.tutar === "number" || typeof s.tutar === "string" ? s.tutar : s.tutar == null ? null : String(s.tutar),
      odemeTipi: typeof s.odemeTipi === "string" ? s.odemeTipi : null,
      kategori: typeof s.kategori === "string" ? s.kategori : null,
    });
  }
  const okunamayan = typeof json.okunamayan === "string" ? json.okunamayan.trim() : "";
  return { kalemler, okunamayan };
}

/** Defter/fiş fotoğrafını okuyacak modele verilen ortak sistem istemi. */
export function defterPromptu(bugun: string, isletme: string): string {
  const yil = bugun.slice(0, 4);
  return [
    "Sen 'Defterdar' muhasebe uygulamasının fotoğraf okuyucusun. Sana elle yazılmış bir muhasebe defteri sayfası ya da fiş fotoğrafı verilir.",
    "Defterdeki HER işlem satırını ayrı kayıt olarak oku. Yazı el yazısı, eğik veya soluk olabilir; en iyi okumanı yap.",
    `Bugün: ${bugun}. İşletme: ${isletme}. Tarih yazılmamışsa tarih null olsun; asla uydurma tarih yazma.`,
    "KURALLAR:",
    "- Sadece fotoğrafta gerçekten görünen işlemleri yaz. Tahmin etme, uydurma, çoğaltma.",
    "- 'TOPLAM', 'YEKÜN', 'GENEL TOPLAM', 'DEVİR', 'BAKİYE', 'BORÇ', 'ALACAK' gibi özet/hesap satırlarını işlem olarak ALMA.",
    "- Tarih gün.ay.yıl biçimindeyse YYYY-MM-DD yaz. Yıl yoksa " + yil + " varsay. Ay adı yazıyorsa (ocak, şubat...) çevir.",
    "- Satış, hizmet, tahsilat, gelen para → tur 'gelir'. Alış, ödeme, gider, çıkan para → tur 'gider'.",
    "- tutar: sadece sayı. Binlik ayırıcı/nokta ve TL işareti olmasın. Örn '1.500,50' → 1500.50.",
    "- 'nakit' → Nakit, 'kart/kredi kartı/pos' → Kart, 'havale/eft/iban/fast' → Havale. Belirsizse Nakit.",
    `- kategori şunlardan biri olmalı: ${KATEGORILER.join(", ")}. Emin değilsen 'Diğer'.`,
    "- aciklama kısa, okunur ve işlemi anlatan bir ifade olsun (ör. 'saç kesimi', 'elektrik faturası').",
    "SADECE şu biçimde JSON döndür, başka hiçbir şey yazma:",
    '{"kayitlar":[{"tarih":"2026-11-12","aciklama":"saç kesimi","tur":"gelir","tutar":350,"odemeTipi":"Nakit","kategori":"Hizmet"}],"okunamayan":"okunamayan satır varsa kısa not"}',
    "Fotoğrafta işlem yoksa kayitlar boş dizi olsun ve okunamayan alanına nedenini yaz.",
  ].join("\n");
}

/** data:image/...;base64,... adresini MIME + base64 gövdesine ayırır. PDF ve metin de kabul. */
export function veriAdresiniAyir(dataUrl: string): { mimeType: string; data: string } | null {
  const m = dataUrl.match(
    /^data:(image\/(?:png|jpe?g|webp|gif|heic|heif)|application\/pdf|text\/(?:plain|csv));base64,([A-Za-z0-9+/=\s]+)$/i,
  );
  if (!m) return null;
  return { mimeType: m[1].toLowerCase(), data: m[2].replace(/\s+/g, "") };
}

/** Gemini'a inline görsel yerine düz metin olarak verilecek dosya türleri. */
export function metinDosyasi(mimeType: string): boolean {
  return /^text\//i.test(mimeType);
}

/** base64 metin dosyasını UTF-8'e çevirir. */
export function base64Metin(data: string): string {
  try {
    if (typeof Buffer !== "undefined") return Buffer.from(data, "base64").toString("utf8");
    return decodeURIComponent(escape(atob(data)));
  } catch {
    return "";
  }
}
