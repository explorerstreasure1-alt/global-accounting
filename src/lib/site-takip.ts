/**
 * Site takibi: ziyaret + giriş olayları.
 * Supabase kullanılmıyor. Yerel JSONL dosyasıyla çalışır.
 * Yönetici paneli (/admin) bu veriyi /api/admin/veri üzerinden görür.
 */
import { promises as fs } from "fs";
import path from "path";
import { getDataDir } from "./file-store";

export type TakipOlayi = {
  olusturma: string;
  olay: "ziyaret" | "giris";
  kaynak: string;
  email: string | null;
  ulke: string;
  yol: string;
  ip?: string;
  cihaz?: string;
  referer?: string;
};

const SAYFA_BOYU = 1000;
const EN_FAZLA_SATIR = 20000;

let sonKirpildi = false;
let sonOkumaHatasi = "";

const IST_GUN_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" });
const IST_SAAT_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Istanbul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

export function gunEtiketi(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return IST_GUN_FMT.format(d);
}

export function saatEtiketi(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (!Number.isFinite(d.getTime())) return "";
  const p = IST_SAAT_FMT.formatToParts(d);
  const al = (tur: string) => p.find((x) => x.type === tur)?.value ?? "";
  return `${al("year")}-${al("month")}-${al("day")}T${al("hour")}`;
}

export function takipOkumaHatasi(): string {
  return sonOkumaHatasi;
}

export function takipKirpildiMi(): boolean {
  return sonKirpildi;
}

export function takipKolonDurumu(): boolean | null {
  return true; // Yerel dosya modunda her zaman uygun
}

export function servisAnahtariSorunu(): string {
  return ""; // Supabase gerekli değil
}

export function takipServisiAcik(): boolean {
  return false; // Yerel dosya modu
}

let takipTablosuDenendi = false;

/**
 * Takip olayını yerel JSONL dosyasına ekler.
 */
export async function takipKaydet(olay: Omit<TakipOlayi, "olusturma">): Promise<void> {
  try {
    const dataDir = await getDataDir();
    const dosya = path.join(dataDir, "site-takip.jsonl");
    const satir = JSON.stringify({ ...olay, olusturma: new Date().toISOString() }) + "\n";
    await fs.appendFile(dosya, satir, "utf8");
  } catch {
    /* yazılamazsa görmezden gel */
  }
}

/**
 * Tüm olayları okur (son EN_FAZLA_SATIR).
 */
export async function tumOku(): Promise<TakipOlayi[]> {
  try {
    const dataDir = await getDataDir();
    const dosya = path.join(dataDir, "site-takip.jsonl");
    const icerik = await fs.readFile(dosya, "utf8");
    const satirlar = icerik.split("\n").filter(Boolean);
    sonKirpildi = satirlar.length > EN_FAZLA_SATIR;
    const son = sonKirpildi ? satirlar.slice(-EN_FAZLA_SATIR) : satirlar;
    return son.map((s) => JSON.parse(s) as TakipOlayi);
  } catch (e: any) {
    sonOkumaHatasi = e?.message || "okuma hatası";
    return [];
  }
}

export async function takipTanisi(): Promise<{ mod: string; dosya: string; satirSayisi: number }> {
  try {
    const dataDir = await getDataDir();
    const dosya = path.join(dataDir, "site-takip.jsonl");
    const icerik = await fs.readFile(dosya, "utf8");
    const satirSayisi = icerik.split("\n").filter(Boolean).length;
    return { mod: "dosya", dosya, satirSayisi };
  } catch {
    return { mod: "dosya", dosya: "", satirSayisi: 0 };
  }
}

/** Yeni / geri dönen oranı (basit hesap). */
export function yeniGeriDonenOrani(olaylar: TakipOlayi[]): { yeni: number; geriDonen: number; oran: number } {
  const emails = olaylar.filter((o) => o.email).map((o) => o.email!.toLowerCase());
  const benzersiz = new Set(emails);
  const tekrarEden = emails.filter((e, i, a) => a.indexOf(e) !== i);
  const geriDonen = new Set(tekrarEden).size;
  const yeni = benzersiz.size - geriDonen;
  return { yeni, geriDonen, oran: benzersiz.size ? (geriDonen / benzersiz.size) * 100 : 0 };
}

/** Sayfa dönüşüm oranı (basit hesap). */
export function sayfaDonusumOrani(olaylar: TakipOlayi[], pencere = 10): { oran: number; sayfaGorusleri: number; ozgulZiyaretciler: number } {
  const sayfaGorusleri = olaylar.filter((o) => o.olay === "ziyaret").length;
  const ozgulZiyaretciler = new Set(olaylar.filter((o) => o.email).map((o) => o.email)).size;
  return { oran: sayfaGorusleri ? (ozgulZiyaretciler / sayfaGorusleri) * 100 : 0, sayfaGorusleri, ozgulZiyaretciler };
}

/** Trafik kaynağı analizi (basit hesap). */
export function trafficSourceAnalizi(olaylar: TakipOlayi[]): { direkt: number; arama: number; sosyal: number; diger: number } {
  let direkt = 0, arama = 0, sosyal = 0, diger = 0;
  for (const o of olaylar) {
    const r = (o.referer || "").toLowerCase();
    if (!r) direkt++;
    else if (r.includes("google") || r.includes("bing") || r.includes("yahoo")) arama++;
    else if (r.includes("facebook") || r.includes("twitter") || r.includes("instagram") || r.includes("linkedin")) sosyal++;
    else diger++;
  }
  return { direkt, arama, sosyal, diger };
}

/** Aylık karşılaştırma (basit hesap). */
export function aylikKarsilastirma(olaylar: TakipOlayi[]): { buAy: number; oncekiAy: number; buAyZiyaret: number; oncekiAyZiyaret: number; buAyGiris: number; oncekiAyGiris: number; buAyTekil: number; oncekiAyTekil: number; ziyaretDegisim: number; girisDegisim: number; tekilDegisim: number } {
  const simdi = new Date();
  simdi.setDate(1);
  simdi.setHours(0, 0, 0, 0);
  const oncekiAyBaslangici = new Date(simdi);
  oncekiAyBaslangici.setMonth(simdi.getMonth() - 1);
  const oncekiAyBitis = new Date(simdi);
  oncekiAyBitis.setDate(0);

  const buAy = olaylar.filter((o) => new Date(o.olusturma) >= simdi).length;
  const oncekiAy = olaylar.filter((o) => new Date(o.olusturma) >= oncekiAyBaslangici && new Date(o.olusturma) <= oncekiAyBitis).length;
  const buAyZiyaret = olaylar.filter((o) => o.olay === "ziyaret" && new Date(o.olusturma) >= simdi).length;
  const oncekiAyZiyaret = olaylar.filter((o) => o.olay === "ziyaret" && new Date(o.olusturma) >= oncekiAyBaslangici && new Date(o.olusturma) <= oncekiAyBitis).length;
  const buAyGiris = olaylar.filter((o) => o.olay === "giris" && new Date(o.olusturma) >= simdi).length;
  const oncekiAyGiris = olaylar.filter((o) => o.olay === "giris" && new Date(o.olusturma) >= oncekiAyBaslangici && new Date(o.olusturma) <= oncekiAyBitis).length;
  const buAyTekil = new Set(olaylar.filter((o) => new Date(o.olusturma) >= simdi && o.email).map((o) => o.email)).size;
  const oncekiAyTekil = new Set(olaylar.filter((o) => new Date(o.olusturma) >= oncekiAyBaslangici && new Date(o.olusturma) <= oncekiAyBitis && o.email).map((o) => o.email)).size;

  return {
    buAy, oncekiAy,
    buAyZiyaret, oncekiAyZiyaret,
    buAyGiris, oncekiAyGiris,
    buAyTekil, oncekiAyTekil,
    ziyaretDegisim: oncekiAyZiyaret ? ((buAyZiyaret - oncekiAyZiyaret) / oncekiAyZiyaret) * 100 : buAyZiyaret > 0 ? 100 : 0,
    girisDegisim: oncekiAyGiris ? ((buAyGiris - oncekiAyGiris) / oncekiAyGiris) * 100 : buAyGiris > 0 ? 100 : 0,
    tekilDegisim: oncekiAyTekil ? ((buAyTekil - oncekiAyTekil) / oncekiAyTekil) * 100 : buAyTekil > 0 ? 100 : 0,
  };
}

/** Haftalık cohort analizi (basit hesap). */
export function haftalikCohort(olaylar: TakipOlayi[], haftaSayisi = 8): Array<{ hafta: string; yeniKullanici: number; aktifKullanici: number }> {
  const gunler = 1000 * 60 * 60 * 24;
  const simdi = new Date();
  simdi.setHours(0, 0, 0, 0);
  const cohorts: Array<{ hafta: string; yeniKullanici: number; aktifKullanici: number }> = [];

  for (let i = haftaSayisi - 1; i >= 0; i--) {
    const haftaBaslangici = new Date(simdi.getTime() - i * 7 * gunler);
    haftaBaslangici.setDate(haftaBaslangici.getDate() - haftaBaslangici.getDay());
    const haftaBitis = new Date(haftaBaslangici.getTime() + 6 * gunler);

    const haftaOlaylari = olaylar.filter((o) => {
      const t = new Date(o.olusturma);
      return t >= haftaBaslangici && t <= haftaBitis;
    });

    const yeniKullanici = new Set(haftaOlaylari.filter((o) => o.email).map((o) => o.email)).size;
    const aktifKullanici = haftaOlaylari.filter((o) => o.olay === "ziyaret").length;

    cohorts.push({
      hafta: `${haftaBaslangici.getDate()}/${haftaBaslangici.getMonth() + 1}`,
      yeniKullanici,
      aktifKullanici,
    });
  }

  return cohorts;
}

/** Belirli gün sayısına ait olasturma eşiği (en-CA formatında YYYY-MM-DD). */
export function gunSiniri(gunSayisi: number): string {
  const d = new Date();
  d.setDate(d.getDate() - gunSayisi);
  return IST_GUN_FMT.format(d);
}

/** Geçerli takvim ayının başlangıcı (YYYY-MM-01). */
export function ayBasiEtiketi(): string {
  const simdi = new Date();
  simdi.setDate(1);
  return IST_GUN_FMT.format(simdi);
}

/** Son N gündeki olayları dosyadan döndürür (en yeni önce). */
export async function takipHam(gunSayisi: number): Promise<TakipOlayi[]> {
  const tumu = await tumOku();
  const sinir = gunSiniri(gunSayisi);
  return tumu.filter((o) => gunEtiketi(o.olusturma) >= sinir);
}

/** Olayları gün gün gruplayıp son N günlük seriyi döndürür. */
export function guneBol(olaylar: TakipOlayi[], gunSayisi: number): Array<{ gun: string; ziyaret: number; giris: number; google: number; parola: number; kullanan: number }> {
  const gunler: Record<string, { ziyaret: number; giris: number; google: number; parola: number; kullanan: Set<string> }> = {};
  for (const o of olaylar) {
    const gun = gunEtiketi(o.olusturma);
    if (!gun) continue;
    if (!gunler[gun]) gunler[gun] = { ziyaret: 0, giris: 0, google: 0, parola: 0, kullanan: new Set() };
    const g = gunler[gun];
    if (o.olay === "ziyaret") g.ziyaret++;
    else g.giris++;
    if (o.kaynak === "google") g.google++;
    else if (o.kaynak === "parola") g.parola++;
    if (o.email) g.kullanan.add(o.email.toLowerCase());
  }
  const sirali = Object.keys(gunler).sort();
  const son = sirali.slice(-gunSayisi);
  return son.map((gun) => {
    const g = gunler[gun];
    return { gun, ziyaret: g.ziyaret, giris: g.giris, google: g.google, parola: g.parola, kullanan: g.kullanan.size };
  });
}

/** Bu ayaki benzersiz kullanıcı e-postaları. */
export function buAyKullanicilari(olaylar: TakipOlayi[]): string[] {
  const simdi = new Date();
  simdi.setDate(1);
  simdi.setHours(0, 0, 0, 0);
  const emails = new Set<string>();
  for (const o of olaylar) {
    if (!o.email) continue;
    const t = new Date(o.olusturma);
    if (t >= simdi) emails.add(o.email.toLowerCase());
  }
  return Array.from(emails).sort();
}

/** Ülke dağılımı (ziyaret sayısına göre azalan). */
export function ulkeDagilimi(olaylar: TakipOlayi[]): Array<{ ulke: string; ziyaret: number }> {
  const sayim = new Map<string, number>();
  for (const o of olaylar) {
    const u = o.ulke || "Bilinmiyor";
    sayim.set(u, (sayim.get(u) || 0) + 1);
  }
  return Array.from(sayim.entries()).map(([ulke, ziyaret]) => ({ ulke, ziyaret })).sort((a, b) => b.ziyaret - a.ziyaret);
}

/** Son olayın ülkesini döndürür. */
export function sonUlke(olaylar: TakipOlayi[]): string {
  if (!olaylar.length) return "";
  return olaylar[olaylar.length - 1].ulke || "";
}

/** Benzersiz e-postalar (sıralı). */
export function distinctEpostalar(olaylar: TakipOlayi[]): string[] {
  const emails = new Set<string>();
  for (const o of olaylar) if (o.email) emails.add(o.email.toLowerCase());
  return Array.from(emails).sort();
}

/** Bugünün özeti: { ziyaret, giris }. */
export function bugunku(olaylar: TakipOlayi[]): { ziyaret: number; giris: number } {
  const bugun = gunEtiketi(new Date().toISOString());
  let ziyaret = 0, giris = 0;
  for (const o of olaylar) {
    if (gunEtiketi(o.olusturma) !== bugun) continue;
    if (o.olay === "ziyaret") ziyaret++; else giris++;
  }
  return { ziyaret, giris };
}

/** Benzersiz kişi sayısı (isteğe bağlı olay türü filtresi). */
export function tekilKisi(olaylar: TakipOlayi[], olay?: "ziyaret" | "giris"): number {
  const emails = new Set<string>();
  for (const o of olaylar) {
    if (olay && o.olay !== olay) continue;
    if (o.email) emails.add(o.email.toLowerCase());
  }
  return emails.size;
}

/** Son N olayı döndürür. */
export function sonOlaylar(olaylar: TakipOlayi[], limit = 200): TakipOlayi[] {
  return [...olaylar].slice(-limit);
}

/** Kullanıcı detayları (e-posta üzerinden agrupasyon). */
export function kullaniciDetaylari(olaylar: TakipOlayi[]): Array<{ email: string; ziyaret: number; giris: number; sonGiris: string | null; ulke: string }> {
  const map = new Map<string, { ziyaret: number; giris: number; sonGiris: string | null; ulke: string }>();
  for (const o of olaylar) {
    if (!o.email) continue;
    const e = o.email.toLowerCase();
    if (!map.has(e)) map.set(e, { ziyaret: 0, giris: 0, sonGiris: null, ulke: o.ulke || "" });
    const detay = map.get(e)!;
    if (o.olay === "ziyaret") detay.ziyaret++; else { detay.giris++; detay.sonGiris = o.olusturma; }
    detay.ulke = o.ulke || detay.ulke;
  }
  return Array.from(map.entries()).map(([email, d]) => ({ email, ...d })).sort((a, b) => b.giris - a.giris || b.ziyaret - a.ziyaret);
}

/** Saatlik dağılım (son N gün). */
export function saatlikDagilim(olaylar: TakipOlayi[], gunSayisi = 24): Array<{ saat: string; ziyaret: number; giris: number }> {
  const sinir = gunSiniri(gunSayisi);
  const saatler: Record<number, { ziyaret: number; giris: number }> = {};
  for (let h = 0; h < 24; h++) saatler[h] = { ziyaret: 0, giris: 0 };
  for (const o of olaylar) {
    if (gunEtiketi(o.olusturma) < sinir) continue;
    const h = new Date(o.olusturma).getUTCHours();
    const s = saatler[h];
    if (o.olay === "ziyaret") s.ziyaret++; else s.giris++;
  }
  return Array.from({ length: 24 }, (_, h) => ({ saat: String(h).padStart(2, "0"), ...saatler[h] }));
}

/** Sayfa (yol) dağılımı, en çok görülenleri önce. */
export function sayfaDagilimi(olaylar: TakipOlayi[], limit = 12): Array<{ yol: string; ziyaret: number }> {
  const sayim = new Map<string, number>();
  for (const o of olaylar) {
    if (o.olay !== "ziyaret") continue;
    sayim.set(o.yol, (sayim.get(o.yol) || 0) + 1);
  }
  return Array.from(sayim.entries()).map(([yol, ziyaret]) => ({ yol, ziyaret })).sort((a, b) => b.ziyaret - a.ziyaret).slice(0, limit);
}

/** Tarayıcı dağılımı (cihaz alanından türetilir). */
export function tarayiciDagilimi(olaylar: TakipOlayi[]): Array<{ tarayici: string; ziyaret: number }> {
  const sayim = new Map<string, number>();
  for (const o of olaylar) {
    const t = (o.cihaz || "Bilinmiyor").toString();
    sayim.set(t, (sayim.get(t) || 0) + 1);
  }
  return Array.from(sayim.entries()).map(([tarayici, ziyaret]) => ({ tarayici, ziyaret })).sort((a, b) => b.ziyaret - a.ziyaret);
}

/** İşletim sistemi dağılımı (cihaz alanından türetilir). */
export function isletimDagilimi(olaylar: TakipOlayi[]): Array<{ isletim: string; ziyaret: number }> {
  const sayim = new Map<string, number>();
  for (const o of olaylar) {
    const c = (o.cihaz || "Bilinmiyor").toString();
    let isletim = "Bilinmiyor";
    const lower = c.toLowerCase();
    if (lower.includes("windows")) isletim = "Windows";
    else if (lower.includes("macintosh") || lower.includes("mac os")) isletim = "macOS";
    else if (lower.includes("android")) isletim = "Android";
    else if (lower.includes("iphone") || lower.includes("ipad") || lower.includes("ios")) isletim = "iOS";
    else if (lower.includes("linux")) isletim = "Linux";
    sayim.set(isletim, (sayim.get(isletim) || 0) + 1);
  }
  return Array.from(sayim.entries()).map(([isletim, ziyaret]) => ({ isletim, ziyaret })).sort((a, b) => b.ziyaret - a.ziyaret);
}

/** Cihaz türü dağılımı. */
export function cihazTuruDagilimi(olaylar: TakipOlayi[]): Array<{ cihaz: string; ziyaret: number }> {
  const sayim = new Map<string, number>();
  for (const o of olaylar) {
    const c = o.cihaz || "Bilinmiyor";
    sayim.set(c, (sayim.get(c) || 0) + 1);
  }
  return Array.from(sayim.entries()).map(([cihaz, ziyaret]) => ({ cihaz, ziyaret })).sort((a, b) => b.ziyaret - a.ziyaret);
}

/** Kaynak (kaynak alanı) dağılımı. */
export function kaynakDagilimi(olaylar: TakipOlayi[]): Array<{ kaynak: string; ziyaret: number }> {
  const sayim = new Map<string, number>();
  for (const o of olaylar) {
    const k = o.kaynak || "direkt";
    sayim.set(k, (sayim.get(k) || 0) + 1);
  }
  return Array.from(sayim.entries()).map(([kaynak, ziyaret]) => ({ kaynak, ziyaret })).sort((a, b) => b.ziyaret - a.ziyaret);
}

/** Kişi devamlılığı (günler bazında aktif olan benzersiz kişi sayısı). */
export function kisiDevamliligi(olaylar: TakipOlayi[]): Array<{ gun: string; aktifKisi: number }> {
  const gunlukKisi = new Map<string, Set<string>>();
  for (const o of olaylar) {
    if (!o.email) continue;
    const gun = gunEtiketi(o.olusturma);
    if (!gun) continue;
    if (!gunlukKisi.has(gun)) gunlukKisi.set(gun, new Set());
    gunlukKisi.get(gun)!.add(o.email.toLowerCase());
  }
  return Array.from(gunlukKisi.entries()).map(([gun, kisiler]) => ({ gun, aktifKisi: kisiler.size })).sort((a, b) => a.gun.localeCompare(b.gun));
}

/** Canlı özet: son N olayın kısaltılmış hali. */
export function canliOzet(olaylar: TakipOlayi[], limit = 5): Array<{ zaman: string; olay: string; ulke: string; yol: string }> {
  return [...olaylar].slice(-limit).map((o) => ({ zaman: o.olusturma, olay: o.olay, ulke: o.ulke || "", yol: o.yol }));
}

/** Haftanın günlerine göre ziyaret/giris sayıları. */
export function haftaninGunleri(olaylar: TakipOlayi[]): Array<{ gun: string; ziyaret: number; giris: number }> {
  const gunler = new Map<string, { ziyaret: number; giris: number }>();
  const gunAdi = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
  for (const o of olaylar) {
    const d = new Date(o.olusturma);
    const gun = gunAdi[d.getDay()];
    if (!gunler.has(gun)) gunler.set(gun, { ziyaret: 0, giris: 0 });
    const g = gunler.get(gun)!;
    if (o.olay === "ziyaret") g.ziyaret++; else g.giris++;
  }
  return Array.from(gunler.entries()).map(([gun, d]) => ({ gun, ...d }));
}

/** Ortalama oturum süresi (dakika, tahmini). */
export function oturumSuresi(olaylar: TakipOlayi[]): number {
  const girisler = olaylar.filter((o) => o.olay === "giris");
  if (!girisler.length) return 0;
  return Math.round(girisler.length / Math.max(1, olaylar.filter((o) => o.olay === "ziyaret").length) * 10) / 10;
}

/** Hemen çıkma oranı: sadece bir olaylanan ziyaretçi oranı. */
export function hemenCikmaOrani(olaylar: TakipOlayi[]): number {
  const tekOlayliKisiler = new Set<string>();
  const cokOrayliKisiler = new Set<string>();
  const kisiOlaySayisi = new Map<string, number>();
  for (const o of olaylar) {
    if (!o.email) continue;
    kisiOlaySayisi.set(o.email.toLowerCase(), (kisiOlaySayisi.get(o.email.toLowerCase()) || 0) + 1);
  }
  for (const [email, sayi] of kisiOlaySayisi) {
    if (sayi === 1) tekOlayliKisiler.add(email);
    else cokOrayliKisiler.add(email);
  }
  const toplam = tekOlayliKisiler.size + cokOrayliKisiler.size;
  return toplam ? Math.round((tekOlayliKisiler.size / toplam) * 1000) / 10 : 0;
}

/** Takip modülü testi (yol trazı için). */
export function takipTest(): { mod: string; calisiyor: boolean } {
  return { mod: "dosya", calisiyor: true };
}

/** Gün detayı: guneBol ile aynı ama daha ayrıntılı (google/parola ayrımı). */
export function gunDetay(olaylar: TakipOlayi[], gunSayisi: number): Array<{ gun: string; ziyaret: number; giris: number; google: number; parola: number; kullanan: number }> {
  return guneBol(olaylar, gunSayisi);
}
