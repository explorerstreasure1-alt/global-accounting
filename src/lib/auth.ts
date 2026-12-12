/**
 * Defterdar - Kimlik doğrulama ve oturum katmanı.
 * Supabase kullanılmaz. Şifreler Node crypto.pbkdf2Sync ile hash'lenir,
 * oturumlar httpOnly çerezle tutulur; session dosya/DB katmanında saklanır.
 */

import { createHash, pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db, hasDatabase } from "@/db";
import { eq } from "drizzle-orm";
import { kullanicilar } from "@/db/schema";
import type { Kullanici, KullaniciGorunum } from "@/lib/types";
import { writeJsonAtomic, getDataDir } from "@/lib/file-store";

const SESSION_COOKIE = "defterdar-ses";
const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // 30 gün (saniye)
const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_KEYLEN = 64;

/** Oturum kaydı. */
export type Oturum = {
  token: string;
  kullaniciId: string;
  olusturma: string;
  sonaErme: string;
};

/** Şifreyi pbkdf2 ile hash'le: tuz$iterasyon$hash. */
export function sifreHashle(sifre: string): string {
  const tuz = randomBytes(16).toString("hex");
  const derived = pbkdf2Sync(sifre, tuz, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, "sha512").toString("hex");
  return `${tuz}$${PBKDF2_ITERATIONS}$${derived}`;
}

/** Şifreyi doğrula. */
export function sifreDogru(sifre: string, sakliHash: string): boolean {
  const parcalar = sakliHash.split("$");
  if (parcalar.length !== 3) return false;
  const [tuz, iterStr, hash] = parcalar;
  const iter = Number(iterStr);
  if (!tuz || !Number.isFinite(iter) || !hash) return false;
  const deneme = pbkdf2Sync(sifre, tuz, iter, PBKDF2_KEYLEN, "sha512").toString("hex");
  return timingSafeEqual(Buffer.from(deneme, "hex"), Buffer.from(hash, "hex"));
}

/** Rastgele oturum token'ı üret. */
export function sesyonTokenUret(): string {
  return randomBytes(32).toString("hex");
}

/** Oturumu dosyaya kaydet. */
async function sesyonKaydet(oturum: Oturum): Promise<void> {
  await writeJsonAtomic(`oturum-${oturum.token}.json`, oturum);
}

/** Token'dan oturumu bul (geçerliyse). */
async function sesyonBul(token: string | null | undefined): Promise<Oturum | null> {
  if (!token) return null;
  try {
    const { promises: fs } = await import("node:fs");
    const raw = await fs.readFile(`${getDataDir()}/oturum-${token}.json`, "utf-8");
    const o = JSON.parse(raw) as Oturum;
    if (new Date(o.sonaErme) > new Date()) return o;
    return null;
  } catch {
    return null;
  }
}

/** Eski oturum dosyalarını temizle. */
async function eskiOturumlariTemizle(): Promise<void> {
  try {
    const { promises: fs } = await import("node:fs");
    const dir = getDataDir();
    const files = await fs.readdir(dir).catch(() => [] as string[]);
    const now = new Date();
    for (const f of files) {
      if (!f.startsWith("oturum-")) continue;
      try {
        const raw = await fs.readFile(`${dir}/${f}`, "utf-8");
        const o = JSON.parse(raw) as Oturum;
        if (new Date(o.sonaErme) <= now) await fs.unlink(`${dir}/${f}`).catch(() => undefined);
      } catch {
        try {
          await fs.unlink(`${dir}/${f}`).catch(() => undefined);
        } catch {
          /* ignore */
        }
      }
    }
  } catch {
    /* ignore */
  }
}

/** Mevcut oturumun sahibi kullanıcıyı döndür. */
export async function mevcutKullanici(): Promise<Kullanici | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  await eskiOturumlariTemizle();
  const oturum = await sesyonBul(token);
  if (!oturum) return null;

  if (hasDatabase && db) {
    const rows = await db.select().from(kullanicilar).where(eq(kullanicilar.id, oturum.kullaniciId)).limit(1);
    if (rows.length === 0) return null;
    const u = rows[0];
    return {
      id: u.id,
      eposta: u.eposta,
      adSoyad: u.adSoyad ?? null,
      olusturmaZamani: u.olusturmaZamani?.toISOString() ?? null,
      sonGiris: u.sonGiris?.toISOString() ?? null,
    };
  }

  // Dosya modu: kullanicilar.json
  const { promises: fs } = await import("node:fs");
  try {
    const raw = await fs.readFile(`${getDataDir()}/kullanicilar.json`, "utf-8");
    const list = JSON.parse(raw) as any[];
    const u = list.find((x) => x.id === oturum.kullaniciId);
    if (!u) return null;
    return { id: u.id, eposta: u.eposta, adSoyad: u.adSoyad ?? null, olusturmaZamani: u.olusturmaZamani ?? null, sonGiris: u.sonGiris ?? null };
  } catch {
    return null;
  }
}

/** Yeni kullanıcı kaydı. */
export async function kayitOl(
  eposta: string,
  sifre: string,
  adSoyad?: string,
  telefon?: string,
  anneAdi?: string,
  gizliNesne?: string,
): Promise<{ ok: true; kullanici: KullaniciGorunum; recoveryPin: string } | { ok: false; hata: string }> {
  const e = eposta.trim().toLowerCase();
  if (!e || !sifre || sifre.length < 6) {
    return { ok: false, hata: "E-posta ve en az 6 karakterlik şifre gerekli." };
  }

  // 6 haneli recovery PIN üretilir
  const recoveryPin = Array.from({ length: 6 }, () => Math.floor(Math.random() * 10)).join("");

  if (hasDatabase && db) {
    const mevcut = await db.select().from(kullanicilar).where(eq(kullanicilar.eposta, e)).limit(1);
    if (mevcut.length > 0) return { ok: false, hata: "Bu e-posta zaten kayıtlı." };
    const id = crypto.randomUUID();
    const now = new Date();
    await db.insert(kullanicilar).values({ id, eposta: e, sifreHash: sifreHashle(sifre), adSoyad: adSoyad || null, olusturmaZamani: now });
    return {
      ok: true,
      kullanici: { id, eposta: e, adSoyad: adSoyad || null, olusturmaZamani: now.toISOString(), sonGiris: null },
      recoveryPin,
    };
  }

  const { promises: fs } = await import("node:fs");
  const dir = getDataDir();
  await fs.mkdir(dir, { recursive: true });
  const dosya = `${dir}/kullanicilar.json`;
  let list: any[] = [];
  try {
    const raw = await fs.readFile(dosya, "utf-8");
    list = JSON.parse(raw);
  } catch {
    list = [];
  }
  if (list.some((u) => u.eposta === e)) return { ok: false, hata: "Bu e-posta zaten kayıtlı." };
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const yeni = {
    id,
    eposta: e,
    sifreHash: sifreHashle(sifre),
    adSoyad: adSoyad || null,
    telefon: telefon || null,
    anneAdi: anneAdi || null,
    gizliNesne: gizliNesne || null,
    recoveryPin,
    olusturmaZamani: now,
    sonGiris: null,
  };
  list.push(yeni);
  await fs.writeFile(dosya, JSON.stringify(list, null, 2), "utf-8");
  return {
    ok: true,
    kullanici: { id: yeni.id, eposta: yeni.eposta, adSoyad: yeni.adSoyad ?? null, olusturmaZamani: yeni.olusturmaZamani, sonGiris: yeni.sonGiris ?? null },
    recoveryPin,
  };
}

/** Giriş yap. Başarılıysa oturum oluşturur ve token döner. */
export async function girisYap(
  eposta: string,
  sifre: string,
): Promise<{ ok: true; kullanici: KullaniciGorunum; token: string } | { ok: false; hata: string }> {
  const e = eposta.trim().toLowerCase();
  if (!e || !sifre) return { ok: false, hata: "E-posta ve şifre gerekli." };

  let kullanici: Kullanici | null = null;

  if (hasDatabase && db) {
    const rows = await db.select().from(kullanicilar).where(eq(kullanicilar.eposta, e)).limit(1);
    if (rows.length === 0) return { ok: false, hata: "E-posta veya şifre hatalı." };
    const u = rows[0];
    if (!sifreDogru(sifre, u.sifreHash)) return { ok: false, hata: "E-posta veya şifre hatalı." };
    kullanici = {
      id: u.id,
      eposta: u.eposta,
      adSoyad: u.adSoyad ?? null,
      olusturmaZamani: u.olusturmaZamani?.toISOString() ?? null,
      sonGiris: u.sonGiris?.toISOString() ?? null,
    };
    await db.update(kullanicilar).set({ sonGiris: new Date() }).where(eq(kullanicilar.id, u.id));
  } else {
    const { promises: fs } = await import("node:fs");
    const dosya = `${getDataDir()}/kullanicilar.json`;
    let list: any[] = [];
    try {
      const raw = await fs.readFile(dosya, "utf-8");
      list = JSON.parse(raw);
    } catch {
      return { ok: false, hata: "E-posta veya şifre hatalı." };
    }
    const u = list.find((x) => x.eposta === e);
    if (!u || !sifreDogru(sifre, u.sifreHash)) return { ok: false, hata: "E-posta veya şifre hatalı." };
    kullanici = { id: u.id, eposta: u.eposta, adSoyad: u.adSoyad ?? null, olusturmaZamani: u.olusturmaZamani, sonGiris: u.sonGiris ?? null };
    u.sonGiris = new Date().toISOString();
    await fs.writeFile(dosya, JSON.stringify(list, null, 2), "utf-8");
  }

  const token = sesyonTokenUret();
  const sonaErme = new Date(Date.now() + SESSION_MAX_AGE * 1000).toISOString();
  await sesyonKaydet({ token, kullaniciId: kullanici.id, olusturma: new Date().toISOString(), sonaErme });
  return { ok: true, kullanici, token };
}

/** Oturumu sonlandır (oturum dosyasını sil). */
export async function cikisYap(token: string | null | undefined): Promise<void> {
  if (token) {
    try {
      const { promises: fs } = await import("node:fs");
      await fs.unlink(`${getDataDir()}/oturum-${token}.json`).catch(() => undefined);
    } catch {
      /* ignore */
    }
  }
}

/** NextResponse içinde çerez ayarla/sil. */
export function sesyonCerezAyarla(token: string | null, headers: Headers): void {
  if (token) {
    headers.set(
      "Set-Cookie",
      `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}; ${process.env.NODE_ENV === "production" ? "Secure;" : ""}`,
    );
  } else {
    headers.set(
      "Set-Cookie",
      `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; ${process.env.NODE_ENV === "production" ? "Secure;" : ""}`,
    );
  }
}

/** İstek çerezlerinden session token'ı oku. */
export function sesyonTokenOku(request: Request): string | null {
  const cookie = request.headers.get("cookie") || "";
  const parca = cookie.split("; ").find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  return parca ? parca.split("=", 2)[1] : null;
}

/** API route koruması: geçerli oturum yoksa null döner. */
export async function korumalıOturum(request: Request): Promise<Kullanici | null> {
  const token = sesyonTokenOku(request);
  if (!token) return null;
  await eskiOturumlariTemizle();
  const oturum = await sesyonBul(token);
  if (!oturum) return null;

  if (hasDatabase && db) {
    const rows = await db.select().from(kullanicilar).where(eq(kullanicilar.id, oturum.kullaniciId)).limit(1);
    if (rows.length === 0) return null;
    const u = rows[0];
    return {
      id: u.id,
      eposta: u.eposta,
      adSoyad: u.adSoyad ?? null,
      olusturmaZamani: u.olusturmaZamani?.toISOString() ?? null,
      sonGiris: u.sonGiris?.toISOString() ?? null,
    };
  }
  const { promises: fs } = await import("node:fs");
  try {
    const raw = await fs.readFile(`${getDataDir()}/kullanicilar.json`, "utf-8");
    const list = JSON.parse(raw) as any[];
    const u = list.find((x) => x.id === oturum.kullaniciId);
    return u ? { id: u.id, eposta: u.eposta, adSoyad: u.adSoyad ?? null, olusturmaZamani: u.olusturmaZamani ?? null, sonGiris: u.sonGiris ?? null } : null;
  } catch {
    return null;
  }
}
