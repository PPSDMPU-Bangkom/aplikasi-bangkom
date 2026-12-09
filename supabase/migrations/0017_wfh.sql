-- Laporan harian kinerja WFH: data diri untuk kop laporan, isi laporan per tanggal WFH,
-- foto absensi pagi/sore (file di Drive), dan penandatangan. PDF dibuat Apps Script dari data ini.
-- Isi laporan disimpan di baris absensi (satu laporan per orang per tanggal), jadi ikut cadangan, hapus, dan arsip.

-- Nullable: file cadangan lama belum punya kedua kolom ini.
alter table bk.anggota add column profil jsonb;
alter table bk.absensi add column laporan jsonb;

create function bk.json_laporan(l jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select case when l is null then null else jsonb_build_object(
    'uraian', coalesce(l->>'uraian', ''), 'hasil', coalesce(l->>'hasil', ''), 'keterangan', coalesce(l->>'keterangan', ''),
    'pagi', l->'pagi', 'sore', l->'sore') end
$$;

create function bk.profil_wfh(a bk.anggota) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'nip', coalesce(a.profil->>'nip', ''), 'status', coalesce(nullif(a.profil->>'status', ''), 'PNS'),
    'pangkat_gol', coalesce(a.profil->>'pangkat_gol', ''), 'jabatan', coalesce(a.profil->>'jabatan', ''),
    'bagian', coalesce(a.profil->>'bagian', ''), 'subbagian', coalesce(a.profil->>'subbagian', ''))
$$;

-- Penandatangan sebelah kiri: koordinator. Bila pegawainya sendiri koordinator, kiri diganti atasan (lihat wfh_pdfdata).
create function bk.penandatangan_wfh() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'koordinator', jsonb_build_object('nama', bk.pengaturan('wfh_koordinator_nama', ''), 'nip', bk.pengaturan('wfh_koordinator_nip', ''),
      'jabatan', bk.pengaturan('wfh_koordinator_jabatan', 'Ketua Tim / Koordinator')),
    'atasan', jsonb_build_object('nama', bk.pengaturan('wfh_atasan_nama', ''), 'nip', bk.pengaturan('wfh_atasan_nip', ''),
      'jabatan', bk.pengaturan('wfh_atasan_jabatan', 'Atasan Langsung')))
$$;

-- Laporan ikut dikirim ke pemilik dan admin saja (aturan yang sama dengan keterangan).
-- Foto laporan dihitung "masih dipakai" dan boleh dibuka pemilik + admin, sama seperti bukti absensi.
do $$
declare
  u record;
  isi text;
begin
  for u in select * from (values
      ('bk.json_absensi(bk.absensi, bk.anggota)', $s$else '{}'::jsonb end$s$,
        $s$else '{}'::jsonb end
      || case when r.laporan is not null and bk.boleh_ubah_absensi(r.user_id, saya)
              then jsonb_build_object('laporan', bk.json_laporan(r.laporan)) else '{}'::jsonb end$s$),
      ('bk.masih_dipakai(text)', $s$a.bukti_file_id = v_file and not a.deleted$s$,
        $s$v_file in (a.bukti_file_id, a.laporan->'pagi'->>'drive_file_id', a.laporan->'sore'->>'drive_file_id') and not a.deleted$s$),
      ('public.drive_akses(jsonb)', $s$x.bukti_file_id = b.drive_file_id and not x.deleted$s$,
        $s$b.drive_file_id in (x.bukti_file_id, x.laporan->'pagi'->>'drive_file_id', x.laporan->'sore'->>'drive_file_id') and not x.deleted$s$)
    ) v(fungsi, cari, ganti)
  loop
    isi := pg_get_functiondef(u.fungsi::regprocedure);
    if position(u.cari in isi) = 0 then raise exception 'Potongan tidak ditemukan di %', u.fungsi; end if;
    execute replace(isi, u.cari, u.ganti);
  end loop;
end $$;

-- ---------- Data diri dan penandatangan ----------

create function public.wfh_data(jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_user text := bk.rapi(coalesce(nullif(p->>'user_id', ''), saya.id));
  a bk.anggota;
begin
  if not bk.boleh_ubah_absensi(v_user, saya) then
    perform bk.galat('FORBIDDEN', 'Anda hanya dapat melihat data laporan WFH milik sendiri.');
  end if;
  select * into a from bk.anggota x where x.id = v_user and not x.deleted;
  if not found then perform bk.galat('NOT_FOUND', 'Anggota tidak ditemukan.'); end if;
  return jsonb_build_object('user_id', a.id, 'nama', a.nama, 'profil', bk.profil_wfh(a),
                            'penandatangan', bk.penandatangan_wfh());
end $$;
revoke execute on function public.wfh_data(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.wfh_data(jsonb) to authenticated;

create function public.wfh_profil_simpan(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_user text := bk.rapi(coalesce(nullif(p->>'user_id', ''), saya.id));
  baru jsonb;
  a bk.anggota;
begin
  if not bk.boleh_ubah_absensi(v_user, saya) then
    perform bk.galat('FORBIDDEN', 'Anda hanya dapat mengubah data diri laporan milik sendiri.');
  end if;
  baru := jsonb_build_object(
    'nip', bk.rapi(p->>'nip'), 'status', bk.rapi(p->>'status'), 'pangkat_gol', bk.rapi(p->>'pangkat_gol'),
    'jabatan', bk.rapi(p->>'jabatan'), 'bagian', bk.rapi(p->>'bagian'), 'subbagian', bk.rapi(p->>'subbagian'));
  if baru->>'nip' !~ '^[0-9 ]{0,30}$' then perform bk.galat('VALIDATION', 'NIP hanya boleh berisi angka.'); end if;
  if exists (select 1 from jsonb_each_text(baru) e where length(e.value) > 120) then
    perform bk.galat('VALIDATION', 'Isian terlalu panjang (maksimal 120 huruf).');
  end if;
  update bk.anggota set profil = baru, updated_at = bk.sekarang(), updated_by = saya.id
   where id = v_user and not deleted returning * into a;
  if not found then perform bk.galat('NOT_FOUND', 'Anggota tidak ditemukan.'); end if;
  perform bk.catat_log(saya.id, 'update', 'ProfilWFH', v_user, jsonb_build_object(
    'target_user_id', v_user, 'oleh_admin', saya.id <> v_user)::text);
  return jsonb_build_object('profil', bk.profil_wfh(a));
end $$;
revoke execute on function public.wfh_profil_simpan(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.wfh_profil_simpan(jsonb) to authenticated;

create function public.wfh_penandatangan_simpan(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  nilai jsonb;
begin
  perform bk.wajib_admin(saya);
  nilai := jsonb_build_object(
    'wfh_koordinator_nama', bk.rapi(p->>'koordinator_nama'), 'wfh_koordinator_nip', bk.rapi(p->>'koordinator_nip'),
    'wfh_koordinator_jabatan', bk.rapi(p->>'koordinator_jabatan'),
    'wfh_atasan_nama', bk.rapi(p->>'atasan_nama'), 'wfh_atasan_nip', bk.rapi(p->>'atasan_nip'),
    'wfh_atasan_jabatan', bk.rapi(p->>'atasan_jabatan'));
  if exists (select 1 from jsonb_each_text(nilai) e where length(e.value) > 120) then
    perform bk.galat('VALIDATION', 'Isian terlalu panjang (maksimal 120 huruf).');
  end if;
  if nilai->>'wfh_koordinator_nip' !~ '^[0-9 ]{0,30}$' or nilai->>'wfh_atasan_nip' !~ '^[0-9 ]{0,30}$' then
    perform bk.galat('VALIDATION', 'NIP hanya boleh berisi angka.');
  end if;
  insert into bk.pengaturan (kunci, nilai, created_by, updated_by, updated_at)
  select e.key, e.value, saya.id, saya.id, bk.sekarang() from jsonb_each_text(nilai) e
  on conflict (kunci) where not deleted
  do update set nilai = excluded.nilai, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  perform bk.catat_log(saya.id, 'update', 'Pengaturan', 'wfh', '{}');
  return jsonb_build_object('penandatangan', bk.penandatangan_wfh());
end $$;
revoke execute on function public.wfh_penandatangan_simpan(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.wfh_penandatangan_simpan(jsonb) to authenticated;

-- ---------- Isi laporan ----------

-- Mengisi laporan satu tanggal. Tanggal yang belum tercatat otomatis dicatat WFH.
create function public.wfh_save(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_user text := bk.rapi(coalesce(nullif(p->>'user_id', ''), saya.id));
  v_tgl text := bk.rapi(p->>'tanggal');
  v_uraian text := bk.rapi(p->>'uraian');
  v_hasil text := bk.rapi(p->>'hasil');
  v_ket text := bk.rapi(p->>'keterangan');
  v_isi jsonb;
  v_status text;
  baris bk.absensi;
begin
  if not bk.boleh_ubah_absensi(v_user, saya) then
    perform bk.galat('FORBIDDEN', 'Anda hanya dapat mengisi laporan WFH milik sendiri.');
  end if;
  if not bk.tgl_sah(v_tgl) then perform bk.galat('VALIDATION', 'Tanggal wajib diisi dengan format YYYY-MM-DD.'); end if;
  if not bk.hari_kerja(v_tgl::date) then
    perform bk.galat('VALIDATION', 'Laporan WFH hanya untuk hari kerja (bukan akhir pekan atau tanggal merah).');
  end if;
  if v_uraian = '' then perform bk.galat('VALIDATION', 'Uraian kegiatan wajib diisi.'); end if;
  if v_hasil = '' then perform bk.galat('VALIDATION', 'Hasil pekerjaan wajib diisi.'); end if;
  if length(v_uraian) > 500 or length(v_hasil) > 500 or length(v_ket) > 300 then
    perform bk.galat('VALIDATION', 'Isian terlalu panjang (uraian dan hasil maksimal 500 huruf, keterangan 300).');
  end if;
  perform 1 from bk.anggota a where a.id = v_user and not a.deleted for no key update;
  if not found then perform bk.galat('NOT_FOUND', 'Anggota tidak ditemukan.'); end if;

  v_isi := jsonb_build_object('uraian', v_uraian, 'hasil', v_hasil, 'keterangan', v_ket);
  insert into bk.absensi as x (user_id, tanggal, status, jenis_cuti, keterangan, created_by, updated_by, updated_at, laporan)
  values (v_user, v_tgl::date, 'WFH', '', '', saya.id, saya.id, bk.sekarang(), v_isi)
  on conflict (user_id, tanggal) where not deleted do update set
    laporan = coalesce(x.laporan, '{}'::jsonb) || v_isi, updated_at = excluded.updated_at, updated_by = excluded.updated_by
    where x.status = 'WFH'
  returning * into baris;
  if not found then
    select x.status into v_status from bk.absensi x where x.user_id = v_user and x.tanggal = v_tgl::date and not x.deleted;
    perform bk.galat('VALIDATION', 'Tanggal ini tercatat ' || v_status || ', bukan WFH. Ubah dulu statusnya di tab Rencana Saya.');
  end if;

  perform bk.catat_log(saya.id, 'save', 'LaporanWFH', baris.id, jsonb_build_object(
    'target_user_id', v_user, 'oleh_admin', saya.id <> v_user, 'tanggal', v_tgl)::text);
  return jsonb_build_object('item', bk.json_absensi(baris, saya));
end $$;
revoke execute on function public.wfh_save(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.wfh_save(jsonb) to authenticated;

-- Mengosongkan laporan (status WFH tetap). Foto yang terlepas diarsipkan Apps Script.
create function public.wfh_delete(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_id text := bk.rapi(p->>'id');
  r bk.absensi;
begin
  if v_id = '' then perform bk.galat('VALIDATION', 'ID absensi wajib diisi.'); end if;
  select * into r from bk.absensi x where x.id = v_id and not x.deleted for update;
  if not found then perform bk.galat('NOT_FOUND', 'Data absensi tidak ditemukan.'); end if;
  if not bk.boleh_ubah_absensi(r.user_id, saya) then
    perform bk.galat('FORBIDDEN', 'Anda hanya dapat menghapus laporan WFH milik sendiri.');
  end if;
  update bk.absensi set laporan = null, updated_at = bk.sekarang(), updated_by = saya.id where id = v_id;
  perform bk.catat_log(saya.id, 'delete', 'LaporanWFH', v_id, jsonb_build_object(
    'target_user_id', r.user_id, 'oleh_admin', saya.id <> r.user_id, 'tanggal', bk.tgl(r.tanggal))::text);
  return jsonb_build_object('deleted', true, 'id', v_id);
end $$;
revoke execute on function public.wfh_delete(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.wfh_delete(jsonb) to authenticated;

-- ---------- Foto absensi (diunggah lewat Apps Script, polanya sama dengan bukti absensi) ----------

create function public.wfh_izinunggah(jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_id text := bk.rapi(p->>'absensi_id');
  pemilik bk.anggota;
begin
  if bk.rapi(p->>'slot') not in ('pagi', 'sore') then perform bk.galat('VALIDATION', 'Pilih foto absensi pagi atau sore.'); end if;
  pemilik := bk.sasaran_bukti(array[v_id], saya);
  return jsonb_build_object('oleh', saya.id, 'max_upload_mb', bk.max_upload_mb(),
    'pemilik_email', case when pemilik.aktif then lower(pemilik.email) else '' end,
    'pemilik_nama', pemilik.nama,
    'tahun', (select to_char(a.tanggal, 'YYYY') from bk.absensi a where a.id = v_id),
    'admin_emails', (select coalesce(jsonb_agg(lower(a.email) order by a.urut), '[]'::jsonb)
                       from bk.anggota a where a.role = 'admin' and a.aktif and not a.deleted));
end $$;
revoke execute on function public.wfh_izinunggah(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.wfh_izinunggah(jsonb) to authenticated;

create function public.wfh_catatfile(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  v_file text := bk.rapi(p->>'drive_file_id');
  v_slot text := bk.rapi(p->>'slot');
  v_id text := bk.rapi(p->>'absensi_id');
  saya bk.anggota;
  pemilik bk.anggota;
  foto jsonb;
begin
  select * into saya from bk.anggota x where x.id = p->>'oleh' and x.aktif and not x.deleted;
  if not found then perform bk.galat('UNAUTHORIZED', 'Akun Anda sedang dinonaktifkan, hubungi admin Bangkom.'); end if;
  if v_file = '' then perform bk.galat('VALIDATION', 'ID file Drive wajib diisi.'); end if;
  if v_slot not in ('pagi', 'sore') then perform bk.galat('VALIDATION', 'Pilih foto absensi pagi atau sore.'); end if;

  perform 1 from bk.absensi a where a.id = v_id for update;
  pemilik := bk.sasaran_bukti(array[v_id], saya);
  foto := jsonb_build_object('drive_file_id', v_file, 'nama', coalesce(p->>'nama', ''),
                             'mime', coalesce(p->>'mime', ''), 'ukuran', (p->>'ukuran')::bigint);
  insert into bk.berkas (drive_file_id, jenis) values (v_file, 'bukti');
  update bk.absensi set laporan = jsonb_set(coalesce(laporan, '{}'::jsonb), array[v_slot], foto, true),
         updated_at = bk.sekarang(), updated_by = saya.id
   where id = v_id;
  perform bk.catat_log(saya.id, 'upload_bukti', 'LaporanWFH', v_id, jsonb_build_object(
    'target_user_id', pemilik.id, 'oleh_admin', saya.id <> pemilik.id, 'slot', v_slot, 'nama', coalesce(p->>'nama', ''))::text);
  return jsonb_build_object('foto', foto, 'warning', '');
end $$;
revoke execute on function public.wfh_catatfile(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.wfh_catatfile(jsonb) to service_role;

-- Hapus satu foto (pagi/sore) dari laporan; filenya diarsipkan Apps Script.
create function public.wfh_deletefoto(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_id text := bk.rapi(p->>'id');
  v_slot text := bk.rapi(p->>'slot');
  r bk.absensi;
begin
  if v_slot not in ('pagi', 'sore') then perform bk.galat('VALIDATION', 'Pilih foto absensi pagi atau sore.'); end if;
  select * into r from bk.absensi x where x.id = v_id and not x.deleted for update;
  if not found then perform bk.galat('NOT_FOUND', 'Data absensi tidak ditemukan.'); end if;
  if not bk.boleh_ubah_absensi(r.user_id, saya) then
    perform bk.galat('FORBIDDEN', 'Anda tidak berhak menghapus foto milik anggota lain.');
  end if;
  update bk.absensi set laporan = laporan - v_slot, updated_at = bk.sekarang(), updated_by = saya.id
   where id = v_id and laporan is not null;
  return jsonb_build_object('deleted', true, 'id', v_id);
end $$;
revoke execute on function public.wfh_deletefoto(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.wfh_deletefoto(jsonb) to authenticated;

-- ---------- Bahan PDF (dipanggil Apps Script atas nama pengguna) ----------

create function public.wfh_pdfdata(jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_user text := bk.rapi(coalesce(nullif(p->>'user_id', ''), saya.id));
  v_bulan text := bk.rapi(p->>'bulan');
  v_tgl text := bk.rapi(p->>'tanggal');
  v_dari date;
  v_sampai date;
  a bk.anggota;
  pf jsonb;
  tt jsonb := bk.penandatangan_wfh();
  kiri jsonb;
  daftar jsonb;
begin
  if not bk.boleh_ubah_absensi(v_user, saya) then
    perform bk.galat('FORBIDDEN', 'Anda hanya dapat mengunduh laporan WFH milik sendiri.');
  end if;
  if v_tgl <> '' then
    if not bk.tgl_sah(v_tgl) then perform bk.galat('VALIDATION', 'Format tanggal harus YYYY-MM-DD.'); end if;
    v_dari := v_tgl::date; v_sampai := v_dari;
  elsif v_bulan ~ '^\d{4}-(0[1-9]|1[0-2])$' then
    v_dari := (v_bulan || '-01')::date; v_sampai := (v_dari + interval '1 month')::date - 1;
  else
    perform bk.galat('VALIDATION', 'Pilih tanggal atau bulan laporan.');
  end if;
  select * into a from bk.anggota x where x.id = v_user and not x.deleted;
  if not found then perform bk.galat('NOT_FOUND', 'Anggota tidak ditemukan.'); end if;
  pf := bk.profil_wfh(a);
  if pf->>'nip' = '' or pf->>'jabatan' = '' then
    perform bk.galat('VALIDATION', 'Lengkapi dulu NIP dan jabatan di "Data Diri Laporan".');
  end if;
  if tt->'koordinator'->>'nama' = '' then
    perform bk.galat('VALIDATION', 'Admin belum mengisi penandatangan laporan WFH (Pengaturan Absensi).');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'tanggal', bk.tgl(r.tanggal), 'uraian', r.laporan->>'uraian', 'hasil', r.laporan->>'hasil',
           'keterangan', coalesce(r.laporan->>'keterangan', ''),
           'foto_pagi', coalesce(r.laporan->'pagi'->>'drive_file_id', ''),
           'foto_sore', coalesce(r.laporan->'sore'->>'drive_file_id', '')) order by r.tanggal), '[]'::jsonb)
    into daftar
    from bk.absensi r
   where r.user_id = v_user and not r.deleted and r.status = 'WFH' and r.tanggal between v_dari and v_sampai
     and coalesce(r.laporan->>'uraian', '') <> '';
  if jsonb_array_length(daftar) = 0 then perform bk.galat('NOT_FOUND', 'Belum ada laporan WFH pada periode itu.'); end if;

  -- Koordinator yang membuat laporan sendiri tidak menandatangani dirinya: kiri diganti atasan.
  kiri := case when replace(pf->>'nip', ' ', '') = replace(tt->'koordinator'->>'nip', ' ', '') and pf->>'nip' <> ''
               then tt->'atasan' else tt->'koordinator' end;
  return jsonb_build_object('pegawai', pf || jsonb_build_object('nama', a.nama), 'kiri', kiri, 'items', daftar);
end $$;
revoke execute on function public.wfh_pdfdata(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.wfh_pdfdata(jsonb) to authenticated;
