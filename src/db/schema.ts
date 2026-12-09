/**
 * Veritabanı Şeması — Drizzle ORM + PostgreSQL (Neon/Railway/Render)
 * Supabase kullanılmıyor. Tüm tablolar işletme (business) bazında izole.
 *
 * Tablolar:
 *  - users: Kullanıcı hesapları (email + şifre)
 *  - sessions: Better Auth oturumları
 *  - accounts: Better Auth hesap bağlantıları
 *  - verifications: E-posta doğrulama tokenları
 *  - businesses: İşletme kayıtları (abonelik durumu dahil)
 *  - customers: Müşteri kartları (işletme bazlı izole)
 *  - visits: Ziyaret / sipariş kayıtları (işletme bazlı izole)
 *  - services: Hizmet ve fiyat tanımları (işletme bazlı izole)
 *  - payments: Ödeme kayıtları (nakit/kart/havale)
 *  - expenses: Gider kayıtları (işletme bazlı izole)
 *  - business_settings: İşletme ayarları (kira, para birimi, vb.)
 *  - subscriptions: Abonelik kayıtları (Polar entegrasyonu)
 *  - subscription_events: Polar webhook olayları (idempotent)
 */

import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
  numeric,
  boolean,
  pgEnum,
  index,
  date as pgDate,
} from "drizzle-orm/pg-core";

// ---------- Enums ----------

export const userRoleEnum = pgEnum("user_role", ["user", "admin"]);
export const subscriptionPlanEnum = pgEnum("subscription_plan", ["free", "pro"]);
export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "active",
  "canceled",
  "expired",
  "past_due",
  "trialing",
]);
export const visitStatusEnum = pgEnum("visit_status", [
  "hazirlaniyor",
  "hazir",
  "teslim",
]);
export const paymentTypeEnum = pgEnum("payment_type", ["nakit", "kart", "havale"]);
export const expenseCategoryEnum = pgEnum("expense_category", [
  "service",
  "groceries",
  "water",
  "utilities",
  "heating",
  "workshop",
  "home",
  "other",
]);

// ---------- Users ----------

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    name: varchar("name", { length: 255 }),
    passwordHash: varchar("password_hash", { length: 255 }),
    role: varchar("role", { length: 20 }).notNull().default("user"),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: varchar("image", { length: 500 }),
    // Güvenlik / kurtarma bilgileri (e-posta doğrulamasız 6 haneli PIN akışı)
    anneAdi: varchar("anne_adi", { length: 255 }).notNull().default(""), // kayıt anında BÜYÜK HARF normalize edilir
    gizliNesne: varchar("gizli_nesne", { length: 100 }).notNull().default(""), // Anahtar, Saat, Gözlük, Yüzük, Cüzdan, Pusula vb.
    telefon: varchar("telefon", { length: 50 }).notNull().default(""), // tam telefon numarası
    pinKodu: varchar("pin_kodu", { length: 255 }).unique(), // Better Auth kayıtında null; kayıt sonrası bcrypt hash doldurulur
    // Eski alanlar geri uyumluluk için korunur (yeni kayıtlarda doldurulmaz)
    secretObject: varchar("secret_object", { length: 100 }),
    phoneLast4: varchar("phone_last4", { length: 4 }),
    secretAnswer: varchar("secret_answer", { length: 100 }),
    recoveryPin: varchar("recovery_pin", { length: 4 }),
    plan: varchar("plan", { length: 20 }).notNull().default("free"),
    subscription_status: varchar("subscription_status", { length: 20 }).notNull().default("active"),
    subscription_ends_at: timestamp("subscription_ends_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
    // Şifre sıfırlama / kurtarma alanları
    passwordResetToken: varchar("password_reset_token", { length: 255 }),
    passwordResetExpires: timestamp("password_reset_expires", { mode: "date" }),
    passwordResetApproved: boolean("password_reset_approved").notNull().default(false),
    recoveryAttempts: integer("recovery_attempts").notNull().default(0),
    recoveryLockedUntil: timestamp("recovery_locked_until", { mode: "date" }),
    // PIN (kurtarma kodu) güvenlik alanları
    pinCreatedAt: timestamp("pin_created_at", { mode: "date" }),
    pinStatus: varchar("pin_status", { length: 20 }).notNull().default("active"), // active | expired | revoked | reset
    pinResetCount: integer("pin_reset_count").notNull().default(0),
  },
  (t) => ({
    emailIdx: index("users_email_idx").on(t.email),
    pinKoduIdx: index("users_pin_kodu_idx").on(t.pinKodu),
  }),
);

// ---------- Better Auth standard tables ----------

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    token: varchar("token", { length: 255 }).notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    tokenIdx: index("sessions_token_idx").on(t.token),
    userIdIdx: index("sessions_user_id_idx").on(t.userId),
  }),
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: varchar("account_id", { length: 255 }).notNull(),
    providerId: varchar("provider_id", { length: 255 }).notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      mode: "date",
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      mode: "date",
    }),
    scope: text("scope"),
    password: varchar("password", { length: 255 }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    userIdIdx: index("accounts_user_id_idx").on(t.userId),
  }),
);

export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: varchar("identifier", { length: 255 }).notNull(),
    value: varchar("value", { length: 255 }).notNull(),
    expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    identifierIdx: index("verifications_identifier_idx").on(t.identifier),
  }),
);

// ---------- Businesses ----------

export const businesses = pgTable(
  "businesses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull().default("My Tailor Shop"),
    locale: varchar("locale", { length: 10 }).notNull().default("en"),
    currency: varchar("currency", { length: 10 }).notNull().default("USD"),
    plan: subscriptionPlanEnum("plan").notNull().default("free"),
    status: subscriptionStatusEnum("status").notNull().default("active"),
    trialEndsAt: timestamp("trial_ends_at", { mode: "date" }),
    polarCustomerId: varchar("polar_customer_id", { length: 255 }),
    polarSubscriptionId: varchar("polar_subscription_id", { length: 255 }),
    polarOrderId: varchar("polar_order_id", { length: 255 }),
    subscriptionEndsAt: timestamp("subscription_ends_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    ownerIdIdx: index("businesses_owner_id_idx").on(t.ownerId),
  }),
);

// ---------- Customers ----------

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    ad: text("ad").notNull(),
    soyad: text("soyad").notNull().default(""),
    telefon: text("telefon").notNull().default(""),
    not: text("not").notNull().default(""),
    silindiAt: timestamp("silindi_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    businessIdIdx: index("customers_business_id_idx").on(t.businessId),
    telefonIdx: index("customers_telefon_idx").on(t.telefon),
  }),
);

// ---------- Services ----------

export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    price: numeric("price", { precision: 14, scale: 2 }).notNull().default("0"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    businessIdIdx: index("services_business_id_idx").on(t.businessId),
  }),
);

// ---------- Visits (Orders) ----------

export const visits = pgTable(
  "visits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    hizmet: text("hizmet").notNull().default(""),
    tutar: numeric("tutar", { precision: 14, scale: 2 }).notNull().default("0"),
    odenen: numeric("odenen", { precision: 14, scale: 2 }),
    tarih: pgDate("tarih").notNull(),
    not: text("not").notNull().default(""),
    durum: visitStatusEnum("durum").notNull().default("hazirlaniyor"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    businessIdIdx: index("visits_business_id_idx").on(t.businessId),
    customerIdIdx: index("visits_customer_id_idx").on(t.customerId),
    tarihIdx: index("visits_tarih_idx").on(t.tarih),
    durumIdx: index("visits_durum_idx").on(t.durum),
  }),
);

// ---------- Payments ----------

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    visitId: uuid("visit_id").references(() => visits.id, {
      onDelete: "set null",
    }),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 10 }).notNull().default("USD"),
    type: paymentTypeEnum("type").notNull().default("nakit"),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    polarOrderId: varchar("polar_order_id", { length: 255 }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    businessIdIdx: index("payments_business_id_idx").on(t.businessId),
    visitIdIdx: index("payments_visit_id_idx").on(t.visitId),
  }),
);

// ---------- Expenses ----------

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    category: expenseCategoryEnum("category").notNull().default("other"),
    description: text("description").notNull().default(""),
    tarih: pgDate("tarih").notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    businessIdIdx: index("expenses_business_id_idx").on(t.businessId),
    tarihIdx: index("expenses_tarih_idx").on(t.tarih),
  }),
);

// ---------- Business Settings ----------

export const businessSettings = pgTable(
  "business_settings",
  {
    id: integer("id").primaryKey().default(1),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    isletmeAdi: varchar("isletme_adi", { length: 200 }).notNull(),
    kiraTutari: numeric("kira_tutari", { precision: 14, scale: 2 }).notNull(),
    kiraPeriyodu: integer("kira_periyodu").notNull().default(6),
    aylikKiraKarsiligi: numeric("aylik_kira_karsiligi", {
      precision: 14,
      scale: 2,
    }).notNull(),
    paraBirimi: varchar("para_birimi", { length: 10 }).notNull().default("TL"),
    kiraSonrakiTarih: pgDate("kira_sonraki_tarih"),
    acilisBakiyesi: numeric("acilis_bakiyesi", {
      precision: 14,
      scale: 2,
    }).notNull().default("0"),
    aiMotor: varchar("ai_motor", { length: 20 }).notNull().default("otomatik"),
    ollamaModel: varchar("ollama_model", { length: 100 }).notNull().default("gemma3:4b"),
    whatsappAlici: varchar("whatsapp_alici", { length: 30 }).notNull().default(""),
    whatsappIsletme: varchar("whatsapp_isletme", {
      length: 30,
    }).notNull().default(""),
    waSablonAlindi: text("wa_sablon_alindi").notNull().default(""),
    waSablonHazir: text("wa_sablon_hazir").notNull().default(""),
    googleYorumLink: text("google_yorum_link").notNull().default(""),
    meslek: varchar("meslek", { length: 60 }).notNull().default(""),
    meslekDiger: varchar("meslek_diger", { length: 300 }).notNull().default(""),
    hizmetSecimiAcik: boolean("hizmet_secimi_acik").notNull().default(true),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    businessIdIdx: index("business_settings_business_id_idx").on(t.businessId),
  }),
);

// ---------- Subscriptions ----------

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    businessId: uuid("business_id").references(() => businesses.id, {
      onDelete: "cascade",
    }),
    plan: subscriptionPlanEnum("plan").notNull().default("free"),
    status: subscriptionStatusEnum("status").notNull().default("active"),
    polarCustomerId: varchar("polar_customer_id", { length: 255 }),
    polarSubscriptionId: varchar("polar_subscription_id", { length: 255 }),
    polarOrderId: varchar("polar_order_id", { length: 255 }),
    trialEndsAt: timestamp("trial_ends_at", { mode: "date" }),
    subscriptionEndsAt: timestamp("subscription_ends_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    userIdIdx: index("subscriptions_user_id_idx").on(t.userId),
    polarCustomerIdIdx: index("subscriptions_polar_customer_id_idx").on(
      t.polarCustomerId,
    ),
    polarSubscriptionIdIdx: index("subscriptions_polar_subscription_id_idx").on(
      t.polarSubscriptionId,
    ),
  }),
);

// ---------- Subscription Events ----------

export const subscriptionEvents = pgTable(
  "subscription_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    eventType: varchar("event_type", { length: 100 }).notNull(),
    eventId: varchar("event_id", { length: 255 }).notNull().unique(),
    polarSubscriptionId: varchar("polar_subscription_id", { length: 255 }),
    polarCustomerId: varchar("polar_customer_id", { length: 255 }),
    data: text("data").notNull().default("{}"),
    processed: boolean("processed").notNull().default(false),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    userIdIdx: index("subscription_events_user_id_idx").on(t.userId),
    eventIdIdx: index("subscription_events_event_id_idx").on(t.eventId),
    processedIdx: index("subscription_events_processed_idx").on(t.processed),
  }),
);

// ---------- Sohbet mesajları (geriye uyumluluk) ----------

export const sohbetMesajlari = pgTable(
  "sohbet_mesajlari",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    rol: varchar("rol", { length: 20 }).notNull(),
    icerik: text("icerik").notNull(),
    olusturmaZamani: timestamp("olusturma_zamani", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    businessIdIdx: index("sohbet_mesajlari_business_id_idx").on(t.businessId),
  }),
);

// ---------- Hesap Kurtarma Sistemi Tabloları ----------

export const accountRecoveryRequests = pgTable(
  "account_recovery_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 255 }).notNull(),
    requestedAt: timestamp("requested_at", { mode: "date" }).notNull().defaultNow(),
    approvedByAdminId: uuid("approved_by_admin_id").references(() => users.id),
    approvedAt: timestamp("approved_at", { mode: "date" }),
    status: varchar("status", { length: 20 }).notNull().default("pending"), // pending | approved | rejected | completed
    token: varchar("token", { length: 255 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
    ip: varchar("ip", { length: 64 }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => ({
    userIdIdx: index("recovery_requests_user_id_idx").on(t.userId),
    tokenIdx: index("recovery_requests_token_idx").on(t.token),
    statusIdx: index("recovery_requests_status_idx").on(t.status),
  }),
);

export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adminId: uuid("admin_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    adminEmail: varchar("admin_email", { length: 255 }).notNull(),
    action: varchar("action", { length: 100 }).notNull(),
    targetUserId: uuid("target_user_id").references(() => users.id),
    targetEmail: varchar("target_email", { length: 255 }),
    details: text("details"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    ip: varchar("ip", { length: 64 }),
  },
  (t) => ({
    adminIdIdx: index("audit_log_admin_id_idx").on(t.adminId),
    createdAtIdx: index("audit_log_created_at_idx").on(t.createdAt),
  }),
);

// ---------- Geriye uyumluluk alias'ları (eski Türkçe importlar) ----------

export const kayitlar = visits;
export const musteriler = customers;
export const ziyaretler = visits;
export const ayarlar = businessSettings;

