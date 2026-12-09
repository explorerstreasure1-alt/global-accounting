-- ============================================================
-- Tailor Ledger — Neon PostgreSQL Şeması (Supabase'siz)
-- Bu dosyayı Neon SQL Editor'de çalıştırın.
-- ============================================================

-- 1) KULLANICILAR
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email varchar(255) not null unique,
  name varchar(255),
  password_hash varchar(255),
  role varchar(20) not null default 'user',
  email_verified boolean not null default false,
  image varchar(500),
  anne_adi varchar(255) not null default '',
  gizli_nesne varchar(100) not null default '',
  telefon varchar(50) not null default '',
  pin_kodu varchar(255) not null default '',
  secret_object varchar(100),
  phone_last4 varchar(4),
  secret_answer varchar(100),
  recovery_pin varchar(4),
  plan varchar(20) not null default 'free',
  subscription_status varchar(20) not null default 'active',
  subscription_ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  password_reset_token varchar(255),
  password_reset_expires timestamptz,
  password_reset_approved boolean not null default false,
  recovery_attempts integer not null default 0,
  recovery_locked_until timestamptz,
  pin_created_at timestamptz,
  pin_status varchar(20) not null default 'active',
  pin_reset_count integer not null default 0
);
create unique index if not exists users_pin_kodu_idx on users(pin_kodu);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  token varchar(255) unique not null,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  ip_address varchar(45),
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sessions_user_id_idx on sessions(user_id);

create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  account_id varchar(255) not null,
  provider_id varchar(255) not null,
  user_id uuid not null references users(id) on delete cascade,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password varchar(255),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists accounts_user_id_idx on accounts(user_id);

create table if not exists verifications (
  id uuid primary key default gen_random_uuid(),
  identifier varchar(255) not null,
  value varchar(255) not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) İŞLETMELER (her kullanıcı bir işletme sahibi = Canva'daki ayrı çalışma alanı)
create table if not exists businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users(id) on delete cascade,
  name text not null default 'My Tailor Shop',
  locale varchar(10) not null default 'en',
  currency varchar(10) not null default 'USD',
  plan varchar(20) not null default 'free' check (plan in ('free', 'pro')),
  status varchar(20) not null default 'active',
  trial_ends_at timestamptz not null default (now() + interval '7 days'),
  polar_customer_id varchar(255),
  polar_subscription_id varchar(255),
  polar_order_id varchar(255),
  subscription_ends_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists businesses_owner_idx on businesses(owner_id);

-- 3) DEFTER TABLOLARI (hepsi business_id ile izole)
create table if not exists kayitlar (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  tarih date not null,
  aciklama text not null,
  kategori varchar(50) not null,
  gelir numeric(14,2) not null default 0,
  gider numeric(14,2) not null default 0,
  odeme_tipi varchar(20) not null,
  kasa_etkisi numeric(14,2) not null,
  olusturma_zamani timestamptz not null default now()
);
create index if not exists kayitlar_business_idx on kayitlar(business_id);

create table if not exists ayarlar (
  id integer primary key generated always as identity,
  business_id uuid not null references businesses(id) on delete cascade,
  isletme_adi varchar(200) not null default 'My Tailor Shop',
  kira_tutari numeric(14,2) not null default 0,
  kira_periyodu integer not null default 6,
  aylik_kira_karsiligi numeric(14,2) not null default 0,
  para_birimi varchar(10) not null default 'USD',
  kira_sonraki_tarih date,
  acilis_bakiyesi numeric(14,2) not null default 0,
  ai_motor varchar(20) not null default 'otomatik',
  ollama_model varchar(100) not null default 'gemma3:4b',
  whatsapp_alici varchar(30) not null default '',
  whatsapp_isletme varchar(30) not null default '',
  wa_sablon_alindi text not null default '',
  wa_sablon_hazir text not null default '',
  google_yorum_link text not null default '',
  meslek varchar(60) not null default '',
  meslek_diger varchar(300) not null default '',
  hizmet_secimi_acik boolean not null default true
);
create unique index if not exists ayarlar_business_uidx on ayarlar(business_id);

create table if not exists sohbet_mesajlari (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  rol varchar(20) not null,
  icerik text not null,
  olusturma_zamani timestamptz not null default now()
);
create index if not exists sohbet_business_idx on sohbet_mesajlari(business_id);

create table if not exists musteriler (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  ad text not null default '',
  soyad text not null default '',
  telefon text not null default '',
  "not" text not null default '',
  silindi_at timestamptz,
  olusturma_zamani timestamptz not null default now()
);
create index if not exists musteriler_business_idx on musteriler(business_id);

create table if not exists ziyaretler (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  musteri_id uuid not null references musteriler(id) on delete cascade,
  hizmet text not null default '',
  tutar numeric(14,2) not null default 0,
  tarih date not null default CURRENT_DATE,
  "not" text not null default '',
  durum varchar(20) not null default 'hazirlaniyor',
  odenen numeric(14,2),
  olusturma_zamani timestamptz not null default now()
);
create index if not exists ziyaretler_business_idx on ziyaretler(business_id);
create index if not exists ziyaretler_musteri_idx on ziyaretler(musteri_id);

-- 4) ŞİFRE SIFIRLAMA TOKENLARI
create table if not exists password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token text not null unique,
  used boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- 5) (İsteğe bağlı) Site takip olayları
create table if not exists site_takip (
  id bigint generated always as identity primary key,
  olusturma timestamptz not null default now(),
  olay varchar(20) not null default 'ziyaret',
  kaynak varchar(20) not null default '',
  email varchar(200),
  ulke varchar(10) not null default '',
  yol varchar(200) not null default '',
  referer varchar(500) not null default '',
  ip varchar(64) not null default '',
  cihaz varchar(300) not null default ''
);
create index if not exists site_takip_olusturma_idx on site_takip(olusturma);

-- Grant'ler (pg_pool / doğrudan bağlantı için gerekli değil ama iyi bir alışkanlık)
grant all on all tables in schema public to pg_database_owner;
grant all on all sequences in schema public to pg_database_owner;
