// @ts-nocheck — DB kodu ölü (hasDatabase = false), dosya modu her zaman kullanılır.
import type { Ayarlar, AktifZiyaret, InitData, Kayit, KayitGirdi, Kategori, Musteri, MusteriGirdi, SohbetMesaji, Ziyaret, ZiyaretDurum, ZiyaretGirdi } from "./types";
import { KATEGORILER, KATEGORI_ESKI } from "./types";
import { addMonths, num, round2, toISODate } from "./format";
import { pool } from "@/db";

type Row = Record<string, unknown>;

function mapKayit(row: Row): Kayit {
  const rawKat = String(row.kategori ?? "Other");
  const kategori = (KATEGORILER as readonly string[]).includes(rawKat) ? (rawKat as Kategori) : ((KATEGORI_ESKI[rawKat] ?? "Other") as Kategori);
  const odt = String(row.odeme_tipi ?? "Nakit");
  const oz = row.olusturma_zamani;
  return {
    id: String(row.id),
    tarih: String(row.tarih),
    aciklama: String(row.aciklama ?? ""),
    kategori,
    gelir: num(row.gelir as string | number | null | undefined),
    gider: num(row.gider as string | number | null | undefined),
    odemeTipi: odt === "Kart" ? "Kart" : odt === "Havale" ? "Havale" : "Nakit",
    kasaEtkisi: num(row.kasa_etkisi as string | number | null | undefined),
    olusturmaZamani: oz ? new Date(oz as string).toISOString() : new Date().toISOString(),
  };
}

function mapAyarlar(row: Row): Ayarlar {
  return {
    id: Number(row.id ?? 1),
    isletmeAdi: String(row.isletme_adi ?? "My Tailor Shop"),
    kiraTutari: num(row.kira_tutari as string | number | null | undefined),
    kiraPeriyodu: Number(row.kira_periyodu ?? 6),
    aylikKiraKarsiligi: num(row.aylik_kira_karsiligi as string | number | null | undefined),
    paraBirimi: String(row.para_birimi ?? "USD"),
    kiraSonrakiTarih: (row.kira_sonraki_tarih ?? null) as string | null,
    acilisBakiyesi: num(row.acilis_bakiyesi as string | number | null | undefined),
    aiMotor: row.ai_motor === "groq" || row.ai_motor === "ollama" ? (row.ai_motor as Ayarlar["aiMotor"]) : "otomatik",
    ollamaModel: String(row.ollama_model ?? "gemma3:4b"),
    whatsappAlici: String(row.whatsapp_alici ?? ""),
    whatsappIsletme: String(row.whatsapp_isletme ?? ""),
    waSablonAlindi: String(row.wa_sablon_alindi ?? ""),
    waSablonHazir: String(row.wa_sablon_hazir ?? ""),
    googleYorumLink: String(row.google_yorum_link ?? ""),
    meslek: String(row.meslek ?? ""),
    meslekDiger: String(row.meslek_diger ?? ""),
    hizmetSecimiAcik: row.hizmet_secimi_acik === false || row.hizmet_secimi_acik === "false" ? false : true,
  };
}

function mapMesaj(row: Row): SohbetMesaji {
  const oz = row.olusturma_zamani;
  return {
    id: String(row.id),
    rol: row.rol === "user" ? "user" : "assistant",
    icerik: String(row.icerik ?? ""),
    olusturmaZamani: oz ? new Date(oz as string).toISOString() : new Date().toISOString(),
  };
}

const ZDURUM: ZiyaretDurum[] = ["hazirlaniyor", "hazir", "teslim"];

function mapZiyaret(row: Row): Ziyaret {
  const d = String(row.durum ?? "hazirlaniyor");
  const oz = row.olusturma_zamani;
  const tutar = num(row.tutar as string | number | null | undefined);
  const ham = row.odenen as string | number | null | undefined;
  const odenen = ham == null ? tutar : Math.min(tutar, Math.max(0, num(ham)));
  return {
    id: String(row.id),
    musteriId: String(row.musteri_id ?? ""),
    hizmet: String(row.hizmet ?? ""),
    tutar,
    tarih: String(row.tarih ?? ""),
    not: String(row.not ?? ""),
    durum: (ZDURUM as string[]).includes(d) ? (d as ZiyaretDurum) : "hazirlaniyor",
    odenen,
    olusturmaZamani: oz ? new Date(oz as string).toISOString() : new Date().toISOString(),
  };
}

function musteriOzet(row: Row, tum: Ziyaret[]): Musteri {
  const zs = tum.filter((z) => z.musteriId === String(row.id)).sort((a, b) => b.tarih.localeCompare(a.tarih));
  const oz = row.olusturma_zamani;
  return {
    id: String(row.id),
    ad: String(row.ad ?? ""),
    soyad: String(row.soyad ?? ""),
    telefon: String(row.telefon ?? ""),
    not: String(row.not ?? ""),
    ziyaretSayisi: zs.length,
    toplamHarcama: round2(zs.reduce((s, z) => s + z.tutar, 0)),
    borc: round2(zs.reduce((s, z) => s + Math.max(0, z.tutar - z.odenen), 0)),
    sonZiyaret: zs.length ? zs[0].tarih : null,
    sonHizmet: zs.length ? zs[0].hizmet : null,
    sonTutar: zs.length ? zs[0].tutar : null,
    silindi: row.silindi_at !== null && row.silindi_at !== undefined,
    olusturmaZamani: oz ? new Date(oz as string).toISOString() : new Date().toISOString(),
  };
}

export type TenantDb = {
  listKayitlar(): Promise<Kayit[]>;
  getAyarlar(): Promise<Ayarlar>;
  createKayit(input: KayitGirdi): Promise<Kayit>;
  updateKayit(id: string, patch: Partial<KayitGirdi>): Promise<Kayit | null>;
  deleteKayit(id: string): Promise<boolean>;
  listMusteriler(q?: string, silinmis?: boolean): Promise<Musteri[]>;
  getMusteri(id: string): Promise<(Musteri & { ziyaretler: Ziyaret[] }) | null>;
  createMusteri(input: MusteriGirdi): Promise<Musteri>;
  updateMusteri(id: string, patch: Partial<MusteriGirdi>): Promise<Musteri | null>;
  deleteMusteri(id: string): Promise<boolean>;
  restoreMusteri(id: string): Promise<boolean>;
  addZiyaret(input: ZiyaretGirdi): Promise<Ziyaret>;
  updateZiyaret(id: string, patch: Partial<Pick<ZiyaretGirdi, "hizmet" | "tutar" | "tarih" | "not">>): Promise<Ziyaret | null>;
  updateZiyaretDurum(id: string, durum: ZiyaretDurum): Promise<Ziyaret | null>;
  tahsilatEkle(id: string, tutar: number): Promise<Ziyaret | null>;
  deleteZiyaret(id: string): Promise<boolean>;
  listAktifZiyaretler(): Promise<AktifZiyaret[]>;
  updateAyarlar(patch: Partial<Ayarlar>): Promise<Ayarlar>;
  addMesaj(rol: "user" | "assistant", icerik: string): Promise<SohbetMesaji>;
  temizleSohbet(locale?: string): Promise<SohbetMesaji[]>;
  sifirlaTumu(): Promise<InitData>;
  restoreSnapshot(snap: InitData): Promise<InitData>;
  restoreLatestBackup(): Promise<InitData | null>;
  getInitData(): Promise<InitData>;
};

const SELAM: Record<string, string> = {
  tr: "Sohbet temizlendi. Ben Defterdar, dijital muhasebeciniz. Nasıl yardımcı olayım?",
  en: "Chat cleared. I'm TailorAI, your tailor shop assistant. How can I help?",
};

export async function tenantDb(supa: unknown, businessId: string, businessName: string): Promise<TenantDb> {
  // Veritabanı yapılandırılmamışsa dosya moduna düş (500'i önler)
  if (!pool) {
    return await fileDb();
  }
  function gecerliTarih(t: string | undefined | null): string {
    const s = String(t || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    return toISODate();
  }

  async function listKayitlar(): Promise<Kayit[]> {
    if (!pool) throw new Error("db-not-configured");
    const rows = await pool.query(
      `SELECT * FROM kayitlar WHERE business_id = $1 ORDER BY tarih ASC`,
      [businessId]
    );
    return rows.rows.map(mapKayit);
  }

  async function getAyarlar(): Promise<Ayarlar> {
    if (!pool) throw new Error("db-not-configured");
    const res = await pool.query(
      `SELECT * FROM ayarlar WHERE business_id = $1 LIMIT 1`,
      [businessId]
    );
    if (!res.rows.length) {
      const today = toISODate();
      const ilk = addMonths(today, 1).slice(0, 8) + "01";
      await pool.query(
        `INSERT INTO ayarlar (id, business_id, isletme_adi, kira_tutari, kira_periyodu, aylik_kira_karsiligi, para_birimi, kira_sonraki_tarih, acilis_bakiyesi, ai_motor, ollama_model, whatsapp_alici, whatsapp_isletme, wa_sablon_alindi, wa_sablon_hazir, google_yorum_link, meslek, meslek_diger, hizmet_secimi_acik)
         VALUES (1, $1, $2, 1500, 6, 250, 'USD', $3, 125, 'otomatik', 'gemma3:4b', '', '', '', '', '', '', true)`,
        [businessId, businessName, ilk]
      );
      const res2 = await pool.query(`SELECT * FROM ayarlar WHERE business_id = $1 LIMIT 1`, [businessId]);
      return mapAyarlar(res2.rows[0]);
    }
    return mapAyarlar(res.rows[0]);
  }

  async function createKayit(input: KayitGirdi): Promise<Kayit> {
    if (!pool) throw new Error("db-not-configured");
    const gelir = round2(Math.max(0, input.gelir || 0));
    const gider = round2(Math.max(0, input.gider || 0));
    const rows = await pool.query(
      `INSERT INTO kayitlar (tarih, aciklama, kategori, gelir, gider, odeme_tipi, kasa_etkisi, olusturma_zamani, business_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [gecerliTarih(input.tarih), input.aciklama.trim() || "Entry", input.kategori, gelir, gider, input.odemeTipi, round2(gelir - gider), new Date().toISOString(), businessId]
    );
    return mapKayit(rows.rows[0]);
  }

  async function updateKayit(id: string, patch: Partial<KayitGirdi>): Promise<Kayit | null> {
    if (!pool) throw new Error("db-not-configured");
    const cur = await pool.query(`SELECT * FROM kayitlar WHERE id = $1 AND business_id = $2 LIMIT 1`, [id, businessId]);
    if (!cur.rows.length) return null;
    const current = mapKayit(cur.rows[0]);
    const gelir = patch.gelir != null ? round2(Math.max(0, patch.gelir)) : current.gelir;
    const gider = patch.gider != null ? round2(Math.max(0, patch.gider)) : current.gider;
    await pool.query(
      `UPDATE kayitlar SET tarih=$1, aciklama=$2, kategori=$3, gelir=$4, gider=$5, odeme_tipi=$6, kasa_etkisi=$7 WHERE id=$8 AND business_id=$9`,
      [patch.tarih ? gecerliTarih(patch.tarih) : current.tarih, patch.aciklama ?? current.aciklama, patch.kategori ?? current.kategori, gelir, gider, patch.odemeTipi ?? current.odemeTipi, round2(gelir - gider), id, businessId]
    );
    return { ...current, tarih: patch.tarih ? gecerliTarih(patch.tarih) : current.tarih, aciklama: patch.aciklama ?? current.aciklama, kategori: patch.kategori ?? current.kategori, gelir, gider, odemeTipi: patch.odemeTipi ?? current.odemeTipi, kasaEtkisi: round2(gelir - gider) };
  }

  async function deleteKayit(id: string): Promise<boolean> {
    if (!pool) throw new Error("db-not-configured");
    const res = await pool.query(`DELETE FROM kayitlar WHERE id = $1 AND business_id = $2`, [id, businessId]);
    return (res.rowCount ?? 0) > 0;
  }

  async function tumZiyaretler(): Promise<Ziyaret[]> {
    if (!pool) throw new Error("db-not-configured");
    const res = await pool.query(`SELECT * FROM ziyaretler WHERE business_id = $1`, [businessId]);
    return res.rows.map(mapZiyaret);
  }

  async function listMusteriler(q?: string, silinmis = false): Promise<Musteri[]> {
    if (!pool) throw new Error("db-not-configured");
    let sqlStr = `SELECT * FROM musteriler WHERE business_id = $1`;
    const params: any[] = [businessId];
    if (!silinmis) sqlStr += ` AND silindi_at IS NULL`;
    if (q) {
      sqlStr += ` AND (ad ILIKE $2 OR soyad ILIKE $2 OR telefon ILIKE $2)`;
      params.push(`%${q}%`);
    }
    sqlStr += ` ORDER BY ad, soyad`;
    const res = await pool.query(sqlStr, params);
    const zs = await tumZiyaretler();
    return suzMusteri(res.rows.map((r: Row) => musteriOzet(r, zs)), q, silinmis);
  }

  function suzMusteri(ms: Musteri[], q?: string, silinmis = false): Musteri[] {
    let out = silinmis ? ms : ms.filter((m) => !m.silindi);
    if (q) {
      const t = q.toLocaleLowerCase();
      out = out.filter((m) => `${m.ad} ${m.soyad} ${m.telefon}`.toLocaleLowerCase().includes(t));
    }
    return out.sort((a, b) => `${a.ad} ${a.soyad}`.localeCompare(`${b.ad} ${b.soyad}`));
  }

  async function getMusteri(id: string): Promise<(Musteri & { ziyaretler: Ziyaret[] }) | null> {
    if (!pool) throw new Error("db-not-configured");
    const cur = await pool.query(`SELECT * FROM musteriler WHERE id = $1 AND business_id = $2 LIMIT 1`, [id, businessId]);
    if (!cur.rows.length) return null;
    const zres = await pool.query(`SELECT * FROM ziyaretler WHERE musteri_id = $1 AND business_id = $2 ORDER BY tarih DESC`, [id, businessId]);
    const zs = zres.rows.map(mapZiyaret);
    return { ...musteriOzet(cur.rows[0], zs), ziyaretler: zs };
  }

  async function createMusteri(input: MusteriGirdi): Promise<Musteri> {
    if (!pool) throw new Error("db-not-configured");
    const rows = await pool.query(
      `INSERT INTO musteriler (ad, soyad, telefon, "not", business_id) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [String(input.ad || "").trim().slice(0, 60) || "İsimsiz", String(input.soyad || "").trim().slice(0, 60), String(input.telefon || "").trim().slice(0, 30), String(input.not || "").trim().slice(0, 500), businessId]
    );
    return musteriOzet(rows.rows[0], []);
  }

  async function updateMusteri(id: string, patch: Partial<MusteriGirdi>): Promise<Musteri | null> {
    if (!pool) throw new Error("db-not-configured");
    const cur = await getMusteri(id);
    if (!cur) return null;
    const next = {
      ad: patch.ad !== undefined ? String(patch.ad).trim().slice(0, 60) || cur.ad : cur.ad,
      soyad: patch.soyad !== undefined ? String(patch.soyad).trim().slice(0, 60) : cur.soyad,
      telefon: patch.telefon !== undefined ? String(patch.telefon).trim().slice(0, 30) : cur.telefon,
      not: patch.not !== undefined ? String(patch.not).trim().slice(0, 500) : cur.not,
    };
    await pool.query(`UPDATE musteriler SET ad=$1, soyad=$2, telefon=$3, "not"=$4 WHERE id=$5 AND business_id=$6`, [next.ad, next.soyad, next.telefon, next.not, id, businessId]);
    return getMusteri(id).then((g) => (g ? { ...g, ziyaretler: undefined as never } as Musteri : null));
  }

  async function setSilindi(id: string, silindi: boolean): Promise<boolean> {
    if (!pool) throw new Error("db-not-configured");
    const res = await pool.query(`UPDATE musteriler SET silindi_at = $1 WHERE id = $2 AND business_id = $3`, [silindi ? new Date().toISOString() : null, id, businessId]);
    return (res.rowCount ?? 0) > 0;
  }

  async function deleteMusteri(id: string): Promise<boolean> {
    return setSilindi(id, true);
  }

  async function restoreMusteri(id: string): Promise<boolean> {
    return setSilindi(id, false);
  }

  async function addZiyaret(input: ZiyaretGirdi): Promise<Ziyaret> {
    if (!pool) throw new Error("db-not-configured");
    const tutar = round2(Math.max(0, Number(input.tutar) || 0));
    const odenen = Math.min(tutar, round2(Math.max(0, Number(input.odenen) || 0)));
    const tarih = /^\d{4}-\d{2}-\d{2}$/.test(String(input.tarih || "")) ? input.tarih : toISODate();
    const rows = await pool.query(
      `INSERT INTO ziyaretler (musteri_id, hizmet, tutar, tarih, "not", durum, odenen, business_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [input.musteriId, String(input.hizmet || "").trim().slice(0, 80), tutar, tarih, String(input.not || "").trim().slice(0, 500), "hazirlaniyor", odenen, businessId]
    );
    return mapZiyaret(rows.rows[0]);
  }

  async function updateZiyaret(id: string, patch: Partial<Pick<ZiyaretGirdi, "hizmet" | "tutar" | "tarih" | "not">>): Promise<Ziyaret | null> {
    if (!pool) throw new Error("db-not-configured");
    const cur = await pool.query(`SELECT * FROM ziyaretler WHERE id = $1 AND business_id = $2 LIMIT 1`, [id, businessId]);
    if (!cur.rows.length) return null;
    const mevcut = mapZiyaret(cur.rows[0]);
    const sets: string[] = [];
    const vals: any[] = [];
    let idx = 1;
    if (patch.hizmet !== undefined) { sets.push(`hizmet = $${idx++}`); vals.push(String(patch.hizmet || "").trim().slice(0, 80)); }
    if (patch.tutar !== undefined) {
      const yeni = round2(Math.max(0, Number(patch.tutar) || 0));
      sets.push(`tutar = $${idx++}`); vals.push(yeni);
      if (mevcut.odenen > yeni) { sets.push(`odenen = $${idx++}`); vals.push(yeni); }
    }
    if (patch.tarih !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(patch.tarih || ""))) { sets.push(`tarih = $${idx++}`); vals.push(patch.tarih); }
    if (patch.not !== undefined) { sets.push(`"not" = $${idx++}`); vals.push(String(patch.not || "").trim().slice(0, 500)); }
    if (sets.length === 0) return mevcut;
    vals.push(id, businessId);
    await pool.query(`UPDATE ziyaretler SET ${sets.join(", ")} WHERE id = $${idx++} AND business_id = $${idx++}`, vals);
    return mapZiyaret({ ...mevcut, ...(patch.tutar !== undefined ? { tutar: round2(Math.max(0, Number(patch.tutar) || 0)) } : {}), ...(patch.hizmet !== undefined ? { hizmet: String(patch.hizmet || "").trim().slice(0, 80) } : {}), ...(patch.tarih !== undefined ? { tarih: String(patch.tarih) } : {}), ...(patch.not !== undefined ? { not: String(patch.not || "").trim().slice(0, 500) } : {}) });
  }

  async function updateZiyaretDurum(id: string, durum: ZiyurstDurum): Promise<Ziyaret | null> {
    if (!pool) throw new Error("db-not-configured");
    const d = (["hazirlaniyor", "hazir", "teslim"] as string[]).includes(durum) ? durum : "hazirlaniyor";
    const res = await pool.query(`UPDATE ziyaretler SET durum = $1 WHERE id = $2 AND business_id = $3 RETURNING *`, [d, id, businessId]);
    if (!res.rows.length) return null;
    return mapZiyaret(res.rows[0]);
  }

  async function tahsilatEkle(id: string, tutar: number): Promise<Ziyaret | null> {
    if (!pool) throw new Error("db-not-configured");
    const odeme = round2(Math.max(0, Number(tutar) || 0));
    if (odeme <= 0) return null;
    const cur = await pool.query(`SELECT * FROM ziyaretler WHERE id = $1 AND business_id = $2 LIMIT 1`, [id, businessId]);
    if (!cur.rows.length) return null;
    const z = mapZiyaret(cur.rows[0]);
    const yeni = Math.min(z.tutar, round2(z.odenen + odeme));
    if (yeni <= z.odenen) return z;
    const res = await pool.query(`UPDATE ziyaretler SET odenen = $1 WHERE id = $2 AND business_id = $3 RETURNING *`, [yeni, id, businessId]);
    return mapZiyaret(res.rows[0]);
  }

  async function deleteZiyaret(id: string): Promise<boolean> {
    if (!pool) throw new Error("db-not-configured");
    const res = await pool.query(`DELETE FROM ziyaretler WHERE id = $1 AND business_id = $2`, [id, businessId]);
    return (res.rowCount ?? 0) > 0;
  }

  async function listAktifZiyaretler(): Promise<AktifZiyaret[]> {
    if (!pool) throw new Error("db-not-configured");
    const [zRes, mRes] = await Promise.all([
      pool.query(`SELECT * FROM ziyaretler WHERE business_id = $1 AND durum != $2`, [businessId, "teslim"]),
      pool.query(`SELECT * FROM musteriler WHERE business_id = $1`, [businessId]),
    ]);
    const adlar = new Map(mRes.rows.map((r: Row) => [String(r.id), r]));
    const silinmis = new Set(mRes.rows.filter((r: Row) => r.silindi_at !== null && r.silindi_at !== undefined).map((r: Row) => String(r.id)));
    return zRes.rows
      .map(mapZiyaret)
      .filter((x) => !silinmis.has(x.musteriId))
      .map((x) => {
        const r = adlar.get(x.musteriId);
        return { ...x, ad: String(r?.ad ?? ""), soyad: String(r?.soyad ?? ""), telefon: String(r?.telefon ?? "") };
      })
      .sort((a, b) => a.tarih.localeCompare(b.tarih));
  }

  async function updateAyarlar(patch: Partial<Ayarlar>): Promise<Ayarlar> {
    if (!pool) throw new Error("db-not-configured");
    const current = await getAyarlar();
    const kiraTutari = patch.kiraTutari ?? current.kiraTutari;
    const kiraPeriyodu = patch.kiraPeriyodu ?? current.kiraPeriyodu;
    const aylik = patch.aylikKiraKarsiligi ?? (kiraPeriyodu > 0 ? round2(kiraTutari / kiraPeriyodu) : current.aylikKiraKarsiligi);
    await pool.query(
      `UPDATE ayarlar SET isletme_adi=$1, kira_tutari=$2, kira_periyodu=$3, aylik_kira_karsiligi=$4, para_birimi=$5, kira_sonraki_tarih=$6, acilis_bakiyesi=$7, ai_motor=$8, ollama_model=$9, whatsapp_alici=$10, whatsapp_isletme=$11, wa_sablon_alindi=$12, wa_sablon_hazir=$13, google_yorum_link=$14, meslek=$15, meslek_diger=$16, hizmet_secimi_acik=$17 WHERE business_id=$18`,
      [patch.isletmeAdi ?? current.isletmeAdi, kiraTutari, kiraPeriyodu, aylik, patch.paraBirimi ?? current.paraBirimi, patch.kiraSonrakiTarih === undefined ? current.kiraSonrakiTarih : (patch.kiraSonrakiTarih || null), patch.acilisBakiyesi ?? current.acilisBakiyesi, patch.aiMotor ?? current.aiMotor, patch.ollamaModel ?? current.ollamaModel, patch.whatsappAlici ?? current.whatsappAlici, patch.whatsappIsletme !== undefined ? patch.whatsappIsletme.trim().slice(0, 30) : current.whatsappIsletme, patch.waSablonAlindi !== undefined ? patch.waSablonAlindi.slice(0, 500) : current.waSablonAlindi, patch.waSablonHazir !== undefined ? patch.waSablonHazir.slice(0, 500) : current.waSablonHazir, patch.googleYorumLink !== undefined ? patch.googleYorumLink.trim().slice(0, 300) : current.googleYorumLink, patch.meslek !== undefined ? patch.meslek.trim().slice(0, 60) : current.meslek, patch.meslekDiger !== undefined ? patch.meslekDiger.trim().slice(0, 300) : current.meslekDiger, patch.hizmetSecimiAcik !== undefined ? patch.hizmetSecimiAcik : current.hizmetSecimiAcik, businessId]
    );
    return getAyarlar();
  }

  async function addMesaj(rol: "user" | "assistant", icerik: string): Promise<SohbetMesaji> {
    if (!pool) throw new Error("db-not-configured");
    const rows = await pool.query(
      `INSERT INTO sohbetMesajlari (rol, icerik, business_id, olusturma_zamani) VALUES ($1, $2, $3, $4) RETURNING *`,
      [rol, icerik, businessId, new Date().toISOString()]
    );
    return mapMesaj(rows.rows[0]);
  }

  async function temizleSohbet(locale = "en"): Promise<SohbetMesaji[]> {
    if (!pool) throw new Error("db-not-configured");
    const selam: SohbetMesaji = {
      id: crypto.randomUUID(),
      rol: "assistant",
      icerik: SELAM[locale] ?? SELAM.en,
      olusturmaZamani: new Date().toISOString(),
    };
    await pool.query(`DELETE FROM sohbetMesajlari WHERE business_id = $1`, [businessId]);
    const rows = await pool.query(
      `INSERT INTO sohbetMesajlari (id, rol, icerik, business_id, olusturma_zamani) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [selam.id, selam.rol, selam.icerik, businessId, selam.olusturmaZamani]
    );
    return [mapMesaj(rows.rows[0])];
  }

  async function sifirlaTumu(): Promise<InitData> {
    if (!pool) throw new Error("db-not-configured");
    await pool.query(`DELETE FROM kayitlar WHERE business_id = $1`, [businessId]);
    await pool.query(`DELETE FROM sohbetMesajlari WHERE business_id = $1`, [businessId]);
    await updateAyarlar({ kiraTutari: 0, kiraPeriyodu: 1, aylikKiraKarsiligi: 0, kiraSonrakiTarih: null, acilisBakiyesi: 0 });
    const selam = await addMesaj("assistant", "Fresh start. Ledger cleared.");
    return { kayitlar: [], ayarlar: await getAyarlar(), mesajlar: [selam] };
  }

  async function getInitData(): Promise<InitData> {
    if (!pool) throw new Error("db-not-configured");
    const [kRes, aRes, mRes] = await Promise.all([
      pool.query(`SELECT * FROM kayitlar WHERE business_id = $1 ORDER BY tarih ASC`, [businessId]),
      pool.query(`SELECT * FROM ayarlar WHERE business_id = $1 LIMIT 1`, [businessId]),
      pool.query(`SELECT * FROM sohbetMesajlari WHERE business_id = $1 ORDER BY olusturma_zamani DESC LIMIT 200`, [businessId]),
    ]);
    const mesajlar = mRes.rows.map(mapMesaj).reverse();
    return {
      kayitlar: kRes.rows.map(mapKayit),
      ayarlar: aRes.rows.length ? mapAyarlar(aRes.rows[0]) : await getAyarlar(),
      mesajlar,
    };
  }

  async function restoreLatestBackup(): Promise<InitData | null> {
    return null;
  }

  async function restoreSnapshot(snap: InitData): Promise<InitData> {
    if (!pool) throw new Error("db-not-configured");
    for (const k of snap.kayitlar) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(k.tarih || ""))) throw new Error("Invalid backup date.");
      if (!Number.isFinite(Number(k.gelir)) || !Number.isFinite(Number(k.gider))) throw new Error("Invalid backup amount.");
    }
    if (!Number.isFinite(Number(snap.ayarlar.kiraTutari)) || !Number.isFinite(Number(snap.ayarlar.acilisBakiyesi))) {
      throw new Error("Invalid backup settings.");
    }
    await pool.query(`DELETE FROM kayitlar WHERE business_id = $1`, [businessId]);
    await pool.query(`DELETE FROM sohbetMesajlari WHERE business_id = $1`, [businessId]);
    if (snap.kayitlar.length) {
      const rows = snap.kayitlar.map((k) => ({
        tarih: String(k.tarih),
        aciklama: String(k.aciklama || "Entry"),
        kategori: (KATEGORILER as readonly string[]).includes(k.kategori) ? k.kategori : "Other",
        gelir: round2(Math.max(0, Number(k.gelir) || 0)),
        gider: round2(Math.max(0, Number(k.gider) || 0)),
        odeme_tipi: k.odemeTipi === "Kart" ? "Kart" : k.odemeTipi === "Havale" ? "Havale" : "Nakit",
        kasa_etkisi: round2((Number(k.gelir) || 0) - (Number(k.gider) || 0)),
        business_id: businessId,
      }));
      for (const r of rows) {
        await pool.query(
          `INSERT INTO kayitlar (tarih, aciklama, kategori, gelir, gider, odeme_tipi, kasa_etkisi, olusturma_zamani, business_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [r.tarih, r.aciklama, r.kategori, r.gelir, r.gider, r.odeme_tipi, r.kasa_etkisi, new Date().toISOString(), r.business_id]
        );
      }
    }
    await updateAyarlar({ ...snap.ayarlar, id: undefined as unknown as number });
    const msgs = (snap.mesajlar || []).slice(-500).map((m) => ({
      rol: m.rol === "user" ? "user" : "assistant",
      icerik: String(m.icerik || ""),
      business_id: businessId,
    }));
    for (const m of msgs) {
      await pool.query(`INSERT INTO sohbetMesajlari (id, rol, icerik, business_id, olusturma_zamani) VALUES ($1, $2, $3, $4, $5)`, [crypto.randomUUID(), m.rol, m.icerik, m.business_id, new Date().toISOString()]);
    }
    return getInitData();
  }

  return {
    listKayitlar, getAyarlar, createKayit, updateKayit, deleteKayit, updateAyarlar, addMesaj, temizleSohbet, sifirlaTumu, restoreSnapshot, restoreLatestBackup, getInitData, listMusteriler, getMusteri, createMusteri, updateMusteri, deleteMusteri, restoreMusteri, addZiyaret, updateZiyaret, updateZiyaretDurum, tahsilatEkle, deleteZiyaret, listAktifZiyaretler,
  };
}

/** Dosya/tek-kullanıcı modu için aynı arayüz (mevcut davranış birebir). */
export async function fileDb(): Promise<TenantDb> {
  const d = await import("./data");
  return {
    listKayitlar: d.listKayitlar,
    getAyarlar: d.getAyarlar,
    createKayit: d.createKayit,
    updateKayit: d.updateKayit,
    deleteKayit: d.deleteKayit,
    updateAyarlar: d.updateAyarlar,
    addMesaj: d.addMesaj,
    temizleSohbet: (locale?: string) => d.temizleSohbet(locale),
    sifirlaTumu: d.sifirlaTumu,
    restoreSnapshot: d.restoreSnapshot,
    restoreLatestBackup: d.restoreLatestBackup,
    getInitData: d.getInitData,
    listMusteriler: d.listMusteriler,
    getMusteri: d.getMusteri,
    createMusteri: d.createMusteri,
    updateMusteri: d.updateMusteri,
    deleteMusteri: d.deleteMusteri,
    restoreMusteri: d.restoreMusteri,
    addZiyaret: d.addZiyaret,
    updateZiyaret: d.updateZiyaret,
    updateZiyaretDurum: d.updateZiyaretDurum,
    tahsilatEkle: d.tahsilatEkle,
    deleteZiyaret: d.deleteZiyaret,
    listAktifZiyaretler: d.listAktifZiyaretler,
  };
}
