-- Struktur database HONEST (salinan dokumentasi)
create extension if not exists pgcrypto with schema extensions;

create table public.admins (email text primary key, created_at timestamptz not null default now());

create table public.honey_references (
  id bigserial primary key, name text not null, origin text, flower text, moisture_pct numeric,
  target_count int not null default 10, notes text, created_at timestamptz not null default now()
);

create table public.devices (
  id text primary key, name text not null, key_hash text not null, firmware text, wifi_ssid text,
  last_seen timestamptz, next_sample_name text,
  next_reference_id bigint references public.honey_references(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.measurements (
  id bigserial primary key,
  device_id text references public.devices(id) on delete set null,
  created_at timestamptz not null default now(),
  sample_name text,
  reference_id bigint references public.honey_references(id) on delete set null,
  temp_c numeric, temp_ok boolean, v_mv numeric, rx_ohm numeric, g_us numeric, g25_us numeric,
  syrup_pct numeric, purity_pct numeric,
  category text not null check (category in ('ASLI','CAMPURAN','TIDAK_DIKENALI','ENCER','PROBE_KERING','CEK_PROBE')),
  notes text
);

create table public.calibration (
  device_id text primary key references public.devices(id) on delete cascade,
  curve jsonb not null,            -- [{"p":0,"g":1200},{"p":20,"g":1037.5},...]
  batas_asli numeric not null default 3,
  batas_encer numeric not null default 1.10,
  cell_k numeric, kcl_checked_at timestamptz,
  version int not null default 1,  -- naik otomatis setiap diubah; alat memakai angka ini
  updated_at timestamptz not null default now()
);

-- Aturan akses (Row Level Security):
-- * Semua orang boleh MELIHAT pengujian, kalibrasi, madu acuan, dan status alat.
-- * Hanya email yang ada di tabel admins yang boleh MENGUBAH.
-- * Data dari alat masuk lewat fungsi ingest (memakai kunci alat), bukan langsung dari browser.
-- * Kolom key_hash pada devices tidak bisa dibaca dari browser.
