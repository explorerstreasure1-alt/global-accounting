export const KATEGORILER = [
  "Rent",
  "Utilities",
  "Water",
  "Heating",
  "Home",
  "Workshop",
  "Service",
  "Groceries",
  "Other",
] as const;

/** Old Turkish values → English (backward compat for existing rows). */
export const KATEGORI_ESKI: Record<string, string> = {
  Kira: "Rent",
  Elektrik: "Utilities",
  Su: "Water",
  "Doğalgaz": "Heating",
  Ev: "Home",
  "İş Yeri": "Workshop",
  Hizmet: "Service",
  Market: "Groceries",
  "Diğer": "Other",
};

export type Kategori = (typeof KATEGORILER)[number];
export type OdemeTipi = "Nakit" | "Kart" | "Havale";

/** Kayıt sırasında kullanıcının seçeceği gizli nesne ikonları (kurumsal, en az 15).
 * `icon` alanı lucide-react SVG bileşen adıdır (frontend'de ui-icon ile render edilir).
 * İsimler ui-icon.tsx'deki MAP anahtarlarıyla birebir aynı olmalıdır. */
export const GIZLI_NESEN_SECENEKLER = [
  { icon: "fileText", labelKey: "gizli_document", deger: "document" },
  { icon: "briefcase", labelKey: "gizli_briefcase", deger: "briefcase" },
  { icon: "banknote", labelKey: "gizli_money", deger: "money" },
  { icon: "gizliClock", labelKey: "gizli_clock", deger: "clock" },
  { icon: "shieldCheck", labelKey: "gizli_shield", deger: "shield" },
  { icon: "gizliLock", labelKey: "gizli_lock", deger: "lock" },
  { icon: "mapPin", labelKey: "gizli_location", deger: "location" },
  { icon: "gizliCalendar", labelKey: "gizli_calendar", deger: "calendar" },
  { icon: "barChart3", labelKey: "gizli_chart", deger: "chart" },
  { icon: "gizliCreditCard", labelKey: "gizli_card", deger: "card" },
  { icon: "building2", labelKey: "gizli_office", deger: "office" },
  { icon: "lockKeyhole", labelKey: "gizli_key", deger: "key" },
  { icon: "target", labelKey: "gizli_target", deger: "target" },
  { icon: "inbox", labelKey: "gizli_inbox", deger: "inbox" },
  { icon: "folder", labelKey: "gizli_folder", deger: "folder" },
] as const;

export type GizliNesne = (typeof GIZLI_NESEN_SECENEKLER)[number]["deger"];

export function gizliNesneGecerliMi(deger: string): deger is GizliNesne {
  return GIZLI_NESEN_SECENEKLER.some((s) => s.deger === deger);
}

export type Kayit = {
  id: string;
  tarih: string;
  aciklama: string;
  kategori: Kategori;
  gelir: number;
  gider: number;
  odemeTipi: OdemeTipi;
  kasaEtkisi: number;
  olusturmaZamani: string;
};

export type KayitGirdi = {
  tarih: string;
  aciklama: string;
  kategori: Kategori;
  gelir: number;
  gider: number;
  odemeTipi: OdemeTipi;
};

export type Ayarlar = {
  id: number;
  isletmeAdi: string;
  kiraTutari: number;
  kiraPeriyodu: number;
  aylikKiraKarsiligi: number;
  paraBirimi: string;
  kiraSonrakiTarih: string | null;
  acilisBakiyesi: number;
  /** AI engine: otomatik (Groq + local), groq (all Groq), ollama (local first) */
  aiMotor: "otomatik" | "groq" | "ollama";
  /** Ollama modeli (ör. gemma3:4b). Ollama kapalıysa Groq devreye girer. */
  ollamaModel: string;
  /** WhatsApp rapor alıcısı (örn. 0556102095). */
  whatsappAlici: string;
  /** İşletmenin WhatsApp numarası (mesajlar bu hesaptan gider). */
  whatsappIsletme: string;
  /** Otomatik WA mesajı: sipariş alındı (boşsa dil varsayılanı). */
  waSablonAlindi: string;
  /** Otomatik WA mesajı: hazır (boşsa dil varsayılanı). */
  waSablonHazir: string;
  /** Google yorum linki (yıldız düğmesi için). */
  googleYorumLink: string;
  /** Meslek / iş kolu (kayıt anketinden). */
  meslek: string;
  /** Meslek "diger" seçildiyse kullanıcının yazdığı hizmetler (virgülle ayrılmış). */
  meslekDiger: string;
  /** Hizmet seçimi açık mı? false ise tümü "Hizmet" işaretlenir, kullanıcı kendisi yazar. */
  hizmetSecimiAcik: boolean;
};

export type SohbetMesaji = {
  id: string;
  rol: "user" | "assistant";
  icerik: string;
  olusturmaZamani: string;
};

export type InitData = {
  kayitlar: Kayit[];
  ayarlar: Ayarlar;
  mesajlar: SohbetMesaji[];
};

export type ChatAction =
  | { type: "open_calendar" }
  | { type: "open_settings" }
  | { type: "choose_backup_file" }
  | { type: "download_backup" }
  | { type: "download_excel"; tip: string; baslangic: string; bitis: string }
  | { type: "print_page" }
  | { type: "open_tab"; tab: "defter" | "asistan" }
  | { type: "navigate_month"; year: number; month: number }
  | { type: "navigate_date"; date: string }
  | { type: "open_report"; report: "z" | "day" | "month"; baslangic?: string; bitis?: string };

export type KategoriOzet = {
  kategori: string;
  gelir: number;
  gider: number;
  net: number;
  adet: number;
};

export type GunlukOzet = {
  tarih: string;
  gelir: number;
  gider: number;
  net: number;
  nakitGelir: number;
  nakitGider: number;
  kartGelir: number;
  kartGider: number;
  havaleGelir: number;
  havaleGider: number;
  adet: number;
};

export type RaporOzet = {
  baslangic: string;
  bitis: string;
  adet: number;
  gelir: number;
  gider: number;
  net: number;
  nakitGelir: number;
  nakitGider: number;
  nakitNet: number;
  kartGelir: number;
  kartGider: number;
  kartNet: number;
  havaleGelir: number;
  havaleGider: number;
  havaleNet: number;
  genelToplam: number;
  acilisBakiyesi: number;
  kapanisBakiyesi: number;
  kategoriler: KategoriOzet[];
  gunler: GunlukOzet[];
  kayitlar: Kayit[];
};

export type Uyari = {
  tip: "dikkat" | "bilgi" | "kritik";
  baslik: string;
  mesaj: string;
};

/** Ziyaret durumu: hazırlanıyor → hazır → teslim edildi */
export type ZiyaretDurum = "hazirlaniyor" | "hazir" | "teslim";

export type Musteri = {
  id: string;
  ad: string;
  soyad: string;
  telefon: string;
  not: string;
  ziyaretSayisi: number;
  toplamHarcama: number;
  /** Kalan veresiye borcu (tutar - odenen toplamı, asla negatif değil). */
  borc: number;
  sonZiyaret: string | null;
  sonHizmet: string | null;
  sonTutar: number | null;
  silindi: boolean;
  olusturmaZamani: string;
};

export type MusteriGirdi = {
  ad: string;
  soyad: string;
  telefon: string;
  not: string;
};

export type Ziyaret = {
  id: string;
  musteriId: string;
  hizmet: string;
  tutar: number;
  tarih: string;
  not: string;
  durum: ZiyaretDurum;
  /** Tahsil edilen kısım (0 = ödenmedi). Kalan = tutar - odenen. */
  odenen: number;
  olusturmaZamani: string;
};

export type ZiyaretGirdi = {
  musteriId: string;
  hizmet: string;
  tutar: number;
  tarih: string;
  not: string;
  odenen?: number;
};

/** Aktif iş: teslim edilmemiş ziyaret + müşteri kimliği. */
export type AktifZiyaret = Ziyaret & {
  ad: string;
  soyad: string;
  telefon: string;
};

/** ---------- Hesap Kurtarma Sistemi Tipleri ---------- */

export type RecoveryStatus = "pending" | "approved" | "rejected" | "completed";

export type AccountRecoveryRequest = {
  id: string;
  userId: string;
  email: string;
  requestedAt: string;
  approvedByAdminId: string | null;
  approvedAt: string | null;
  status: RecoveryStatus;
  token: string;
  expiresAt: string;
  ip: string | null;
  createdAt: string;
};

export type AdminAuditLog = {
  id: string;
  adminId: string;
  adminEmail: string;
  action: string;
  targetUserId: string | null;
  targetEmail: string | null;
  details: string | null;
  createdAt: string;
  ip: string | null;
};

export type RecoveryRequestWithUser = AccountRecoveryRequest & {
  userEmail: string;
  userName: string | null;
};

/** PIN durumu türleri */
export type PinStatus = "active" | "expired" | "revoked" | "reset";
