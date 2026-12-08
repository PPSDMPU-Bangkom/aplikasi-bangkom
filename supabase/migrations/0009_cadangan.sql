-- Cadangan dan pemulihan data database ke/dari JSON.
-- Hanya bisa dipanggil dengan kunci rahasia (service_role) oleh Apps Script.

-- Mengambil seluruh isi tabel (kecuali bk.sesi_login) dalam bentuk JSON terurut.
create function public.cadangan_ambil(jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  urutan constant text[] := array['anggota', 'pengaturan', 'hari_libur', 'saldo_cuti', 'surat', 'surat_file',
    'disposisi', 'tindak_lanjut', 'komentar', 'absensi', 'log_aktivitas', 'berkas'];
  t text;
  baris jsonb;
  tabel jsonb := '{}'::jsonb;
  punya_urut boolean;
  punya_id boolean;
  sql_ambil text;
begin
  foreach t in array urutan loop
    if to_regclass('bk.' || t) is not null then
      -- Cek apakah tabel punya kolom 'urut' atau 'id' untuk urutan pasti saat pemulihan.
      select exists (
        select 1 from pg_catalog.pg_attribute a
         where a.attrelid = to_regclass('bk.' || t) and a.attname = 'urut' and a.attnum > 0 and not a.attisdropped
      ) into punya_urut;

      select exists (
        select 1 from pg_catalog.pg_attribute a
         where a.attrelid = to_regclass('bk.' || t) and a.attname = 'id' and a.attnum > 0 and not a.attisdropped
      ) into punya_id;

      if punya_urut then
        -- Kolom urut dibuang agar saat dipulihkan identity terisi ulang secara berurutan.
        sql_ambil := format(
          'select coalesce(jsonb_agg(to_jsonb(x) - ''urut'' order by x.urut), ''[]''::jsonb) from bk.%I x',
          t
        );
      elsif punya_id then
        sql_ambil := format(
          'select coalesce(jsonb_agg(to_jsonb(x) order by x.id collate "C"), ''[]''::jsonb) from bk.%I x',
          t
        );
      else
        -- Tabel seperti bk.berkas yang kunci utamanya drive_file_id.
        sql_ambil := format(
          'select coalesce(jsonb_agg(to_jsonb(x) order by x.drive_file_id collate "C"), ''[]''::jsonb) from bk.%I x',
          t
        );
      end if;

      execute sql_ambil into baris;
      tabel := tabel || jsonb_build_object(t, baris);
    end if;
  end loop;

  return jsonb_build_object(
    'versi', 1,
    'dibuat', bk.waktu(bk.sekarang()),
    'tabel', tabel
  );
end $$;
revoke execute on function public.cadangan_ambil(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.cadangan_ambil(jsonb) to service_role;

-- Memulihkan data dari cadangan atau hasil pindah Spreadsheet ke database kosong.
create function public.cadangan_pulihkan(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  urutan constant text[] := array['anggota', 'pengaturan', 'hari_libur', 'saldo_cuti', 'surat', 'surat_file',
    'disposisi', 'tindak_lanjut', 'komentar', 'absensi', 'log_aktivitas', 'berkas'];
  t text;
  jumlah jsonb := '{}'::jsonb;
  n int;
begin
  -- Cegah menimpa database yang sudah aktif dipakai.
  if exists (select 1 from bk.anggota) then
    perform bk.galat('CONFLICT', 'Database tujuan sudah berisi data anggota. Pemulihan hanya boleh ke database kosong.');
  end if;

  -- is distinct from: versi yang tidak disebut sama sekali juga harus ditolak.
  if p->'versi' is distinct from '1'::jsonb then
    perform bk.galat('VALIDATION', 'Versi format cadangan tidak dikenali (harus versi 1).');
  end if;

  perform bk.impor(p);
  perform bk.isi_berkas();

  foreach t in array urutan loop
    if to_regclass('bk.' || t) is not null then
      execute format('select count(*)::int from bk.%I', t) into n;
      jumlah := jumlah || jsonb_build_object(t, n);
    end if;
  end loop;

  return jsonb_build_object('jumlah', jumlah);
end $$;
revoke execute on function public.cadangan_pulihkan(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.cadangan_pulihkan(jsonb) to service_role;
