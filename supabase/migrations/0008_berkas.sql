-- Catatan file Drive. File tetap di Google Drive; database hanya tahu file mana milik siapa,
-- mana yang sudah tidak dipakai (dipindah ke Arsip oleh Apps Script), dan siapa boleh membukanya.

create table bk.berkas (
  drive_file_id text primary key,
  jenis text not null check (jenis in ('surat', 'tindak_lanjut', 'bukti')),
  dibuat timestamptz not null default bk.sekarang(),
  diarsip_at timestamptz
);
alter table bk.berkas enable row level security;

-- Aturan arsip backend lama: file masih dipakai selama masih ada catatan hidup yang merujuknya.
create function bk.masih_dipakai(v_file text) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from bk.surat_file f join bk.surat s on s.id = f.surat_id
                  where f.drive_file_id = v_file and not f.deleted and not s.deleted)
      or exists (select 1 from bk.tindak_lanjut t
                  where not t.deleted and t.file_ids @> jsonb_build_array(jsonb_build_object('drive_file_id', v_file)))
      or exists (select 1 from bk.absensi a where a.bukti_file_id = v_file and not a.deleted)
$$;

-- Dipakai saat impor data lama: daftarkan file yang sudah ada. Yang sudah tidak dipakai dianggap sudah diarsip.
create function bk.isi_berkas() returns void language sql set search_path = '' as $$
  insert into bk.berkas (drive_file_id, jenis, diarsip_at)
  select x.id, min(x.jenis), case when bk.masih_dipakai(x.id) then null else bk.sekarang() end
    from (
      select drive_file_id as id, 'surat' as jenis from bk.surat_file
      union all
      select e->>'drive_file_id', 'tindak_lanjut' from bk.tindak_lanjut t,
             jsonb_array_elements(case when jsonb_typeof(t.file_ids) = 'array' then t.file_ids else '[]'::jsonb end) e
      union all
      select bukti_file_id, 'bukti' from bk.absensi
    ) x
   where coalesce(x.id, '') <> ''
   group by x.id
  on conflict (drive_file_id) do nothing
$$;

-- ---------- Pemeriksaan sasaran (dipakai izin dan catat) ----------

-- Data surat yang dibutuhkan Apps Script untuk menentukan folder; bentuknya seperti baris sheet lama (semua teks).
create function bk.json_surat_drive(s bk.surat) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'jenis', s.jenis, 'nomor_surat', s.nomor_surat, 'no_agenda', s.no_agenda,
    'tahun', coalesce(s.tahun::text, ''), 'tanggal_surat', coalesce(bk.tgl(s.tanggal_surat), ''),
    'tanggal_terima_kirim', coalesce(bk.tgl(s.tanggal_terima_kirim), ''))
$$;

-- Daftar id absensi dari payload: dirapikan, tanpa ganda, urutan tetap.
create function bk.daftar_id_bukti(p jsonb) returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(v order by n), '{}')
    from (
      select bk.rapi(e) as v, min(n) as n
        from jsonb_array_elements_text(
               case when jsonb_typeof(p->'absensi_ids') = 'array' then p->'absensi_ids'
                    when coalesce(p->>'absensi_id', '') <> '' then jsonb_build_array(p->>'absensi_id')
                    else '[]'::jsonb end) with ordinality as x(e, n)
       where bk.rapi(e) <> ''
       group by 1
    ) unik
$$;

-- Semua baris harus ada, milik satu anggota, dan boleh diubah pemanggil. Mengembalikan pemiliknya.
create function bk.sasaran_bukti(ids text[], saya bk.anggota) returns bk.anggota
language plpgsql stable set search_path = '' as $$
declare
  v_id text;
  r bk.absensi;
  v_pemilik text;
  pemilik bk.anggota;
begin
  if coalesce(array_length(ids, 1), 0) = 0 then
    perform bk.galat('VALIDATION', 'ID absensi wajib diisi untuk mengunggah bukti.');
  end if;
  foreach v_id in array ids loop
    select * into r from bk.absensi x where x.id = v_id and not x.deleted;
    if not found then perform bk.galat('NOT_FOUND', 'Data absensi tidak ditemukan.'); end if;
    if v_pemilik is null then
      v_pemilik := r.user_id;
    elsif r.user_id <> v_pemilik then
      perform bk.galat('VALIDATION', 'Satu bukti hanya dapat ditautkan ke absensi satu anggota.');
    end if;
    if not bk.boleh_ubah_absensi(r.user_id, saya) then
      perform bk.galat('FORBIDDEN', 'Anda tidak berhak mengunggah bukti pada absensi anggota lain.');
    end if;
  end loop;
  select * into pemilik from bk.anggota x where x.id = v_pemilik and not x.deleted;
  if not found then perform bk.galat('NOT_FOUND', 'Pemilik data absensi tidak ditemukan.'); end if;
  return pemilik;
end $$;

-- ---------- Dipanggil Apps Script atas nama pengguna: boleh unggah atau tidak ----------

create function public.berkas_izin(jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_aksi text := coalesce(p->>'aksi', '');
  v_id text;
  s bk.surat;
  t bk.tindak_lanjut;
  ids text[];
  pemilik bk.anggota;
  hasil jsonb := jsonb_build_object('oleh', saya.id);
begin
  if v_aksi = 'drive.sinkronAkses' then
    perform bk.wajib_admin(saya);
    return hasil;
  end if;
  hasil := hasil || jsonb_build_object('max_upload_mb', bk.max_upload_mb());

  if v_aksi = 'surat.uploadFile' then
    v_id := bk.rapi(p->>'surat_id');
    if v_id = '' then perform bk.galat('VALIDATION', 'ID dokumen wajib diisi.'); end if;
    select * into s from bk.surat x where x.id = v_id and not x.deleted;
    if not found then perform bk.galat('NOT_FOUND', 'Dokumen tidak ditemukan.'); end if;
    return hasil || jsonb_build_object('surat', bk.json_surat_drive(s));

  elsif v_aksi = 'tindaklanjut.uploadFile' then
    v_id := bk.rapi(p->>'tindak_lanjut_id');
    if v_id = '' then perform bk.galat('VALIDATION', 'ID laporan tindak lanjut wajib diisi.'); end if;
    select * into t from bk.tindak_lanjut x where x.id = v_id and not x.deleted;
    if not found then perform bk.galat('NOT_FOUND', 'Laporan tindak lanjut tidak ditemukan.'); end if;
    select * into s from bk.surat x where x.id = t.surat_id and not x.deleted;
    if not found then perform bk.galat('NOT_FOUND', 'Dokumen induk tidak ditemukan.'); end if;
    return hasil || jsonb_build_object('surat', bk.json_surat_drive(s),
      'tindak_lanjut', jsonb_build_object('id', t.id, 'surat_id', t.surat_id));

  elsif v_aksi = 'absensi.uploadBukti' then
    ids := bk.daftar_id_bukti(p);
    pemilik := bk.sasaran_bukti(ids, saya);
    return hasil || jsonb_build_object(
      'pemilik_email', case when pemilik.aktif then lower(pemilik.email) else '' end,
      'pemilik_nama', pemilik.nama,
      'tahun', (select to_char(a.tanggal, 'YYYY') from bk.absensi a where a.id = ids[1]),
      'admin_emails', (select coalesce(jsonb_agg(lower(a.email) order by a.urut), '[]'::jsonb)
                         from bk.anggota a where a.role = 'admin' and a.aktif and not a.deleted));
  end if;

  perform bk.galat('VALIDATION', 'Jenis unggahan tidak dikenali.');
end $$;
revoke execute on function public.berkas_izin(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.berkas_izin(jsonb) to authenticated;

-- ---------- Khusus Apps Script (kunci rahasia / service_role) ----------

-- Dicatat setelah file masuk Drive. Semua diperiksa ulang: selama unggah, data bisa sudah berubah.
create function public.berkas_catat(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  v_aksi text := coalesce(p->>'aksi', '');
  v_file text := bk.rapi(p->>'drive_file_id');
  v_nama text := coalesce(p->>'nama', '');
  v_mime text := coalesce(p->>'mime', '');
  v_ukuran bigint := (p->>'ukuran')::bigint;
  saya bk.anggota;
  f bk.surat_file;
  t bk.tindak_lanjut;
  ids text[];
  pemilik bk.anggota;
  entri jsonb;
begin
  select * into saya from bk.anggota x where x.id = p->>'oleh' and x.aktif and not x.deleted;
  if not found then perform bk.galat('UNAUTHORIZED', 'Akun Anda sedang dinonaktifkan, hubungi admin Bangkom.'); end if;
  if v_file = '' then perform bk.galat('VALIDATION', 'ID file Drive wajib diisi.'); end if;

  insert into bk.berkas (drive_file_id, jenis) values (v_file,
    case v_aksi when 'surat.uploadFile' then 'surat' when 'tindaklanjut.uploadFile' then 'tindak_lanjut' else 'bukti' end);

  if v_aksi = 'surat.uploadFile' then
    perform bk.kunci_surat(bk.rapi(p->>'surat_id'));
    insert into bk.surat_file (surat_id, drive_file_id, nama, mime, ukuran, created_by, updated_by, updated_at)
    values (bk.rapi(p->>'surat_id'), v_file, v_nama, v_mime, v_ukuran, saya.id, saya.id, bk.sekarang()) returning * into f;
    perform bk.catat_log(saya.id, 'upload', 'SuratFile', f.id,
      jsonb_build_object('surat_id', f.surat_id, 'nama', v_nama)::text);
    return jsonb_build_object('file', jsonb_build_object(
      'id', f.id, 'surat_id', f.surat_id, 'drive_file_id', f.drive_file_id, 'nama', f.nama, 'mime', f.mime,
      'ukuran', f.ukuran, 'created_at', bk.waktu(f.created_at), 'created_by', f.created_by, 'created_by_nama', saya.nama));

  elsif v_aksi = 'tindaklanjut.uploadFile' then
    entri := jsonb_build_object('id', gen_random_uuid()::text, 'drive_file_id', v_file,
      'nama', v_nama, 'mime', v_mime, 'ukuran', v_ukuran);
    -- Satu update: dua unggahan bersamaan tidak saling menimpa daftar file.
    update bk.tindak_lanjut x
       set file_ids = (case when jsonb_typeof(x.file_ids) = 'array' then x.file_ids else '[]'::jsonb end) || jsonb_build_array(entri),
           updated_at = bk.sekarang(), updated_by = saya.id
     where x.id = bk.rapi(p->>'tindak_lanjut_id') and not x.deleted returning * into t;
    if not found then perform bk.galat('NOT_FOUND', 'Laporan tindak lanjut tidak ditemukan.'); end if;
    perform bk.catat_log(saya.id, 'upload', 'TindakLanjut', t.id,
      jsonb_build_object('surat_id', t.surat_id, 'nama', v_nama)::text);
    return jsonb_build_object('file', entri);

  elsif v_aksi = 'absensi.uploadBukti' then
    ids := bk.daftar_id_bukti(p);
    perform 1 from bk.absensi a where a.id = any(ids) order by a.id for update;
    pemilik := bk.sasaran_bukti(ids, saya);
    update bk.absensi set bukti_file_id = v_file, bukti_nama = v_nama, bukti_mime = v_mime, bukti_ukuran = v_ukuran,
           updated_at = bk.sekarang(), updated_by = saya.id
     where id = any(ids);
    perform bk.catat_log(saya.id, 'upload_bukti', 'Absensi', ids[1], jsonb_build_object(
      'target_user_id', pemilik.id, 'oleh_admin', saya.id <> pemilik.id, 'absensi_ids', to_jsonb(ids), 'nama', v_nama)::text);
    return jsonb_build_object('bukti', jsonb_build_object(
      'drive_file_id', v_file, 'nama', v_nama, 'mime', v_mime, 'ukuran', v_ukuran), 'warning', '');
  end if;

  perform bk.galat('VALIDATION', 'Jenis unggahan tidak dikenali.');
end $$;
revoke execute on function public.berkas_catat(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.berkas_catat(jsonb) to service_role;

create function public.berkas_tugas(jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('arsip', coalesce(jsonb_agg(jsonb_build_object('drive_file_id', b.drive_file_id) order by b.dibuat), '[]'::jsonb))
    from bk.berkas b
   where b.diarsip_at is null and not bk.masih_dipakai(b.drive_file_id)
$$;
revoke execute on function public.berkas_tugas(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.berkas_tugas(jsonb) to service_role;

create function public.berkas_tandai_arsip(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  update bk.berkas set diarsip_at = bk.sekarang()
   where diarsip_at is null and drive_file_id in (
     select jsonb_array_elements_text(case when jsonb_typeof($1->'ids') = 'array' then $1->'ids' else '[]'::jsonb end));
  get diagnostics n = row_count;
  return jsonb_build_object('jumlah', n);
end $$;
revoke execute on function public.berkas_tandai_arsip(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.berkas_tandai_arsip(jsonb) to service_role;

-- Daftar lengkap yang seharusnya: Apps Script menyamakan akses Drive dengan ini.
create function public.drive_akses(jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'anggota', (select coalesce(jsonb_agg(jsonb_build_object('email', lower(a.email), 'role', a.role, 'aktif', a.aktif)
                                          order by a.urut), '[]'::jsonb)
                  from bk.anggota a where not a.deleted),
    'bukti', (select coalesce(jsonb_agg(jsonb_build_object('drive_file_id', b.drive_file_id, 'pemirsa',
                (select coalesce(jsonb_agg(v.email order by v.email collate "C"), '[]'::jsonb)
                   from (select distinct lower(a.email) as email from bk.anggota a
                          where a.aktif and not a.deleted and (a.role = 'admin' or a.id in (
                                select x.user_id from bk.absensi x where x.bukti_file_id = b.drive_file_id and not x.deleted))) v))
                order by b.dibuat), '[]'::jsonb)
                from bk.berkas b
               where b.jenis = 'bukti' and b.diarsip_at is null and bk.masih_dipakai(b.drive_file_id)))
$$;
revoke execute on function public.drive_akses(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.drive_akses(jsonb) to service_role;
