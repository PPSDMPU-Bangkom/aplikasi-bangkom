-- Fondasi: skema privat bk, waktu WIB, galat, tabel dasar, dan pintu impor data.
-- Tabel bk TIDAK terbuka ke API. Browser hanya bisa memanggil fungsi di skema public.

do $$ begin
  execute format('alter database %I set timezone to %L', current_database(), 'Asia/Jakarta');
end $$;

-- Fungsi baru tidak otomatis terbuka. Tiap fungsi API tetap revoke + grant sendiri.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

create schema bk;
revoke all on schema bk from public;

-- ---------- Waktu ----------
-- Semua logika memakai bk.sekarang()/bk.hari_ini(); tes bisa mengunci jamnya.
create function bk.sekarang() returns timestamptz language sql stable as
$$ select coalesce(nullif(current_setting('bk.sekarang_uji', true), '')::timestamptz, now()) $$;

create function bk.hari_ini() returns date language sql stable as
$$ select (bk.sekarang() at time zone 'Asia/Jakarta')::date $$;

-- Format yang sama dengan backend lama; '' bila kosong.
create function bk.waktu(t timestamptz) returns text language sql stable as
$$ select coalesce(to_char(t at time zone 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS"+07:00"'), '') $$;

create function bk.tgl(d date) returns text language sql stable as
$$ select coalesce(to_char(d, 'YYYY-MM-DD'), '') $$;

-- ---------- Galat ----------
-- Tampilan membaca hint sebagai kode (UNAUTHORIZED, FORBIDDEN, VALIDATION, NOT_FOUND, CONFLICT).
create function bk.galat(kode text, pesan text) returns void language plpgsql as
$$ begin raise exception using message = pesan, hint = kode; end $$;

-- ---------- Tabel dasar ----------
create table bk.anggota (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default bk.sekarang(),
  created_by text not null default '',
  updated_at timestamptz,
  updated_by text not null default '',
  deleted boolean not null default false,
  nama text not null default '',
  email text not null default '',
  role text not null default '',
  aktif boolean not null default false,
  foto_url text not null default '',
  pref_email jsonb
);
create unique index anggota_email on bk.anggota (lower(email)) where not deleted;

create table bk.pengaturan (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default bk.sekarang(),
  created_by text not null default '',
  updated_at timestamptz,
  updated_by text not null default '',
  deleted boolean not null default false,
  kunci text not null default '',
  nilai text not null default ''
);
create unique index pengaturan_kunci on bk.pengaturan (kunci) where not deleted;

-- user_id sengaja tanpa references: log tidak boleh menghalangi hapus/impor anggota.
create table bk.log_aktivitas (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default bk.sekarang(),
  created_by text not null default '',
  updated_at timestamptz,
  updated_by text not null default '',
  deleted boolean not null default false,
  user_id text not null default '',
  aksi text not null default '',
  entitas text not null default '',
  entitas_id text not null default '',
  detail text not null default ''
);
create index log_entitas on bk.log_aktivitas (entitas, entitas_id);
create index log_aksi_user on bk.log_aktivitas (aksi, user_id);

-- Kapan tiap sesi login Supabase pertama kali dipakai (dasar batas 7 hari).
-- Barisnya tidak pernah dihapus, supaya sesi lama tidak bisa "didaftarkan ulang".
create table bk.sesi_login (
  session_id text primary key,
  anggota_id text not null references bk.anggota(id) on delete cascade,
  dibuat timestamptz not null default bk.sekarang()
);

alter table bk.anggota enable row level security;
alter table bk.pengaturan enable row level security;
alter table bk.log_aktivitas enable row level security;
alter table bk.sesi_login enable row level security;

-- ---------- Bantuan ----------
create function bk.catat_log(pelaku text, aksi text, entitas text, entitas_id text, detail text)
returns void language sql as $$
  insert into bk.log_aktivitas (user_id, created_by, updated_by, updated_at, aksi, entitas, entitas_id, detail)
  values (coalesce(nullif(pelaku, ''), 'system'), coalesce(nullif(pelaku, ''), 'system'),
          coalesce(nullif(pelaku, ''), 'system'), bk.sekarang(),
          aksi, entitas, coalesce(entitas_id, ''), coalesce(detail, ''))
$$;

create function bk.pengaturan(kunci text, bawaan text) returns text language sql stable as $$
  select coalesce(
    (select p.nilai from bk.pengaturan p
      where p.kunci = pengaturan.kunci and p.nilai <> '' and not p.deleted limit 1),
    bawaan)
$$;

insert into bk.pengaturan (kunci, nilai, created_by, updated_by, updated_at) values
  ('sisa_cuti_maks', '6', 'system', 'system', bk.sekarang()),
  ('cuti_bersama_potong_saldo', 'false', 'system', 'system', bk.sekarang()),
  ('saldo_cuti_tahunan_default', '12', 'system', 'system', bk.sekarang()),
  ('max_upload_mb', '20', 'system', 'system', bk.sekarang());

-- ---------- Impor data ----------
-- Satu pintu untuk data uji, pemulihan cadangan, dan pindah dari Spreadsheet.
-- Menerima {"tabel": {nama: [baris]}}; tabel yang disebut diganti isinya.
-- Nilai boleh bertipe (cadangan) atau teks semua (sel Spreadsheet).
create function bk.impor(data jsonb) returns void language plpgsql set search_path = '' as $$
declare
  urutan constant text[] := array['anggota', 'pengaturan', 'hari_libur', 'saldo_cuti', 'surat', 'surat_file',
    'disposisi', 'tindak_lanjut', 'komentar', 'absensi', 'log_aktivitas', 'berkas'];
  tabel jsonb := coalesce(data->'tabel', '{}'::jsonb);
  t text;
  i int;
  baris jsonb;
  bersih jsonb;
  kolom text;
begin
  for t in select jsonb_object_keys(tabel) loop
    if not t = any(urutan) then
      perform bk.galat('VALIDATION', 'Tabel tidak dikenal: ' || t);
    end if;
  end loop;

  -- Hapus dari anak ke induk, isi dari induk ke anak.
  for i in reverse array_length(urutan, 1)..1 loop
    t := urutan[i];
    if tabel ? t and to_regclass('bk.' || t) is not null then
      execute format('delete from bk.%I', t);
    end if;
  end loop;

  foreach t in array urutan loop
    if tabel ? t and to_regclass('bk.' || t) is not null then
      for baris in select jsonb_array_elements(tabel->t) loop
        -- Kolom kosong dibuang supaya nilai bawaan tabel berlaku; kolom asing diabaikan.
        select jsonb_object_agg(a.attname::text,
                 case when a.atttypid = 'jsonb'::regtype and jsonb_typeof(baris->(a.attname::text)) = 'string'
                      then (baris->>(a.attname::text))::jsonb
                      else baris->(a.attname::text) end),
               string_agg(quote_ident(a.attname::text), ', ')
          into bersih, kolom
          from pg_catalog.pg_attribute a
         where a.attrelid = to_regclass('bk.' || t) and a.attnum > 0 and not a.attisdropped
           and baris ? (a.attname::text)
           and jsonb_typeof(baris->(a.attname::text)) <> 'null'
           and not (a.atttypid <> 'text'::regtype and baris->(a.attname::text) = '""'::jsonb);
        if kolom is not null then
          execute format('insert into bk.%I (%s) select %s from jsonb_populate_record(null::bk.%I, $1)',
                         t, kolom, kolom, t) using bersih;
        end if;
      end loop;
    end if;
  end loop;
end $$;
