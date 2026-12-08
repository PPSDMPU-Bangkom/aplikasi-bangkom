-- Disposisi, laporan tindak lanjut, komentar, dan Tugas Saya. Sama dengan backend/Disposisi.js.
-- Yang menambah baris di bawah sebuah dokumen mengunci dokumennya dulu (bk.kunci_surat),
-- supaya tidak ada baris aktif yang tertinggal di bawah dokumen yang sedang dihapus.

-- Baris disposisi persis seperti sel sheet (semua teks): jawaban disposisi.update dan updateStatus lama.
create function bk.json_disposisi(d bk.disposisi) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', d.id, 'created_at', bk.waktu(d.created_at), 'created_by', d.created_by,
    'updated_at', bk.waktu(d.updated_at), 'updated_by', d.updated_by, 'deleted', d.deleted::text,
    'surat_id', d.surat_id, 'penerima_id', d.penerima_id, 'instruksi', d.instruksi, 'catatan', d.catatan,
    'deadline', bk.tgl(d.deadline), 'status', d.status, 'selesai_at', bk.waktu(d.selesai_at),
    'status_by', d.status_by, 'status_at', bk.waktu(d.status_at))
$$;

create function bk.kunci_disposisi(v_id text) returns bk.disposisi language plpgsql set search_path = '' as $$
declare
  d bk.disposisi;
begin
  select * into d from bk.disposisi x where x.id = v_id and not x.deleted for update;
  if not found then perform bk.galat('NOT_FOUND', 'Disposisi tidak ditemukan.'); end if;
  return d;
end $$;

-- Ubah/hapus disposisi: pembuatnya atau admin, dan belum Selesai.
create function bk.wajib_kelola_disposisi(d bk.disposisi, a bk.anggota) returns void
language plpgsql set search_path = '' as $$
begin
  if d.status = 'selesai' then
    perform bk.galat('VALIDATION', 'Disposisi yang sudah Selesai tidak dapat diubah atau dihapus.');
  end if;
  if a.role <> 'admin' and d.created_by <> a.id then
    perform bk.galat('FORBIDDEN', 'Hanya pembuat disposisi atau admin yang dapat mengubah atau menghapus disposisi ini.');
  end if;
end $$;

create function public.disposisi_create(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_surat text := bk.rapi(p->>'surat_id');
  daftar jsonb := case when jsonb_typeof(p->'penerima_ids') = 'array' then p->'penerima_ids' else '[]'::jsonb end;
  v_instruksi text := bk.rapi(p->>'instruksi');
  v_catatan text := bk.rapi(p->>'catatan');
  v_deadline text := bk.rapi(p->>'deadline');
  ids text[];
  v_penerima text;
  s bk.surat;
  d bk.disposisi;
  hasil jsonb := '[]'::jsonb;
begin
  if v_surat = '' then perform bk.galat('VALIDATION', 'ID dokumen wajib diisi.'); end if;
  if jsonb_array_length(daftar) = 0 then perform bk.galat('VALIDATION', 'Pilih minimal satu penerima disposisi.'); end if;
  if v_instruksi = '' then perform bk.galat('VALIDATION', 'Instruksi disposisi wajib diisi.'); end if;
  if v_deadline <> '' and not bk.tgl_sah(v_deadline) then
    perform bk.galat('VALIDATION', 'Format deadline harus YYYY-MM-DD.');
  end if;

  -- Buang yang kosong dan ganda, urutan pilihan dipertahankan.
  select array_agg(id order by ke) into ids from (
    select bk.rapi(x.nilai) as id, min(x.ke) as ke
      from jsonb_array_elements_text(daftar) with ordinality as x(nilai, ke)
     where bk.rapi(x.nilai) <> '' group by 1
  ) u;
  if ids is null then perform bk.galat('VALIDATION', 'Pilih minimal satu penerima disposisi.'); end if;

  s := bk.kunci_surat(v_surat);
  if exists (select 1 from unnest(ids) as i(id)
              where not exists (select 1 from bk.anggota a where a.id = i.id and a.aktif and not a.deleted)) then
    perform bk.galat('VALIDATION', 'Ada penerima disposisi yang tidak valid atau sudah nonaktif.');
  end if;

  -- Tanda terlaksana manual dibersihkan karena status kini mengikuti disposisi.
  if s.terlaksana_manual then
    update bk.surat set terlaksana_manual = false, terlaksana_at = null, terlaksana_by = '',
      updated_at = bk.sekarang(), updated_by = saya.id where id = v_surat;
  end if;

  foreach v_penerima in array ids loop
    insert into bk.disposisi (surat_id, penerima_id, instruksi, catatan, deadline, status, status_by, status_at,
      created_by, updated_by, updated_at)
    values (v_surat, v_penerima, v_instruksi, v_catatan, nullif(v_deadline, '')::date, 'belum_dikerjakan',
      saya.id, bk.sekarang(), saya.id, saya.id, bk.sekarang())
    returning * into d;

    perform bk.catat_log(saya.id, 'create', 'Disposisi', d.id, jsonb_build_object(
      'surat_id', v_surat, 'penerima_id', v_penerima, 'instruksi', v_instruksi, 'deadline', v_deadline)::text);

    hasil := hasil || jsonb_build_object(
      'id', d.id, 'surat_id', d.surat_id, 'penerima_id', d.penerima_id,
      'penerima_nama', bk.nama_pengguna(d.penerima_id), 'instruksi', d.instruksi, 'catatan', d.catatan,
      'deadline', bk.tgl(d.deadline), 'status', d.status, 'selesai_at', '',
      'created_at', bk.waktu(d.created_at), 'created_by', d.created_by, 'created_by_nama', saya.nama);
  end loop;

  return jsonb_build_object('items', hasil);
end $$;
revoke execute on function public.disposisi_create(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.disposisi_create(jsonb) to authenticated;

create function public.disposisi_update(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_id text := bk.rapi(p->>'id');
  v_instruksi text := bk.rapi(p->>'instruksi');
  v_catatan text := bk.rapi(p->>'catatan');
  v_deadline text := bk.rapi(p->>'deadline');
  d bk.disposisi;
begin
  if v_id = '' then perform bk.galat('VALIDATION', 'ID disposisi wajib diisi.'); end if;
  if v_instruksi = '' then perform bk.galat('VALIDATION', 'Instruksi disposisi wajib diisi.'); end if;
  if v_deadline <> '' and not bk.tgl_sah(v_deadline) then
    perform bk.galat('VALIDATION', 'Format deadline harus YYYY-MM-DD.');
  end if;
  d := bk.kunci_disposisi(v_id);
  perform bk.wajib_kelola_disposisi(d, saya);

  update bk.disposisi set instruksi = v_instruksi, catatan = v_catatan, deadline = nullif(v_deadline, '')::date,
    updated_at = bk.sekarang(), updated_by = saya.id
   where id = v_id returning * into d;

  perform bk.catat_log(saya.id, 'update', 'Disposisi', v_id, jsonb_build_object(
    'surat_id', d.surat_id, 'penerima_id', d.penerima_id, 'instruksi', v_instruksi, 'deadline', v_deadline)::text);
  return jsonb_build_object('item', bk.json_disposisi(d));
end $$;
revoke execute on function public.disposisi_update(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.disposisi_update(jsonb) to authenticated;

create function public.disposisi_delete(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_id text := bk.rapi(p->>'id');
  d bk.disposisi;
begin
  if v_id = '' then perform bk.galat('VALIDATION', 'ID disposisi wajib diisi.'); end if;
  d := bk.kunci_disposisi(v_id);
  perform bk.wajib_kelola_disposisi(d, saya);

  update bk.disposisi set deleted = true, updated_at = bk.sekarang(), updated_by = saya.id where id = v_id;
  perform bk.catat_log(saya.id, 'delete', 'Disposisi', v_id,
    jsonb_build_object('surat_id', d.surat_id, 'penerima_id', d.penerima_id)::text);
  return jsonb_build_object('deleted', true, 'id', v_id);
end $$;
revoke execute on function public.disposisi_delete(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.disposisi_delete(jsonb) to authenticated;

-- Menandai Selesai dan membuka kembali yang sudah Selesai hanya boleh oleh penerimanya.
create function public.disposisi_updatestatus(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_id text := bk.rapi(p->>'id');
  v_status text := bk.rapi(p->>'status');
  lama bk.disposisi;
  d bk.disposisi;
begin
  if v_id = '' then perform bk.galat('VALIDATION', 'ID disposisi wajib diisi.'); end if;
  lama := bk.kunci_disposisi(v_id);
  if v_status not in ('belum_dikerjakan', 'proses', 'selesai') then
    perform bk.galat('VALIDATION', 'Status disposisi tidak valid.');
  end if;
  if v_status = 'selesai' and lama.penerima_id is distinct from saya.id then
    perform bk.galat('FORBIDDEN', 'Hanya penerima disposisi yang dapat menandai disposisi ini Selesai.');
  end if;
  if lama.status = 'selesai' and v_status <> 'selesai' and lama.penerima_id is distinct from saya.id then
    perform bk.galat('FORBIDDEN', 'Hanya penerima disposisi yang dapat membuka kembali disposisi yang sudah Selesai.');
  end if;

  update bk.disposisi set status = v_status,
    selesai_at = case when v_status = 'selesai' then bk.sekarang() end,
    status_by = saya.id, status_at = bk.sekarang(), updated_at = bk.sekarang(), updated_by = saya.id
   where id = v_id returning * into d;

  perform bk.catat_log(saya.id, 'status', 'Disposisi', v_id, jsonb_build_object(
    'surat_id', d.surat_id, 'penerima_id', d.penerima_id, 'status_lama', lama.status, 'status_baru', v_status)::text);
  return jsonb_build_object('item', bk.json_disposisi(d));
end $$;
revoke execute on function public.disposisi_updatestatus(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.disposisi_updatestatus(jsonb) to authenticated;

-- File laporan menyusul lewat tindaklanjut.uploadFile di Apps Script.
create function public.tindaklanjut_create(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_surat text := bk.rapi(p->>'surat_id');
  v_disposisi text := bk.rapi(p->>'disposisi_id');
  v_isi text := bk.rapi(p->>'isi');
  v_balasan text := bk.rapi(p->>'surat_balasan_id');
  ada_file boolean := coalesce(p->>'has_files', '') not in ('', 'false', '0');
  t bk.tindak_lanjut;
begin
  if v_surat = '' then perform bk.galat('VALIDATION', 'ID dokumen wajib diisi.'); end if;
  if v_isi = '' and not ada_file and v_balasan = '' then
    perform bk.galat('VALIDATION', 'Isi laporan, lampiran file, atau tautan surat balasan minimal salah satu wajib diisi.');
  end if;
  perform bk.kunci_surat(v_surat);
  if v_disposisi <> '' and not exists (select 1 from bk.disposisi d
       where d.id = v_disposisi and d.surat_id = v_surat and not d.deleted) then
    perform bk.galat('VALIDATION', 'Disposisi yang dipilih tidak ditemukan pada dokumen ini.');
  end if;
  if v_balasan <> '' and not exists (select 1 from bk.surat s
       where s.id = v_balasan and s.jenis = 'keluar' and not s.deleted) then
    perform bk.galat('VALIDATION', 'Surat keluar balasan yang dipilih tidak ditemukan.');
  end if;

  insert into bk.tindak_lanjut (disposisi_id, surat_id, isi, surat_balasan_id, created_by, updated_by, updated_at)
  values (nullif(v_disposisi, ''), v_surat, v_isi, v_balasan, saya.id, saya.id, bk.sekarang())
  returning * into t;

  perform bk.catat_log(saya.id, 'create', 'TindakLanjut', t.id,
    jsonb_build_object('surat_id', v_surat, 'disposisi_id', v_disposisi)::text);
  return jsonb_build_object('item', jsonb_build_object(
    'id', t.id, 'disposisi_id', v_disposisi, 'surat_id', t.surat_id, 'isi', t.isi, 'files', t.file_ids,
    'surat_balasan_id', t.surat_balasan_id, 'created_at', bk.waktu(t.created_at), 'created_by', t.created_by,
    'created_by_nama', saya.nama));
end $$;
revoke execute on function public.tindaklanjut_create(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.tindaklanjut_create(jsonb) to authenticated;

-- Soft delete; file laporannya dipindah ke Arsip oleh Apps Script.
create function public.tindaklanjut_delete(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_id text := bk.rapi(p->>'id');
  t bk.tindak_lanjut;
begin
  if v_id = '' then perform bk.galat('VALIDATION', 'ID laporan tindak lanjut wajib diisi.'); end if;
  select * into t from bk.tindak_lanjut x where x.id = v_id and not x.deleted for update;
  if not found then perform bk.galat('NOT_FOUND', 'Laporan tindak lanjut tidak ditemukan.'); end if;
  if saya.role <> 'admin' and t.created_by <> saya.id then
    perform bk.galat('FORBIDDEN', 'Hanya pembuat laporan atau admin yang dapat menghapus laporan tindak lanjut ini.');
  end if;

  update bk.tindak_lanjut set deleted = true, updated_at = bk.sekarang(), updated_by = saya.id where id = v_id;
  perform bk.catat_log(saya.id, 'delete', 'TindakLanjut', v_id,
    jsonb_build_object('surat_id', t.surat_id, 'disposisi_id', coalesce(t.disposisi_id, ''))::text);
  return jsonb_build_object('deleted', true, 'id', v_id, 'warning', '');
end $$;
revoke execute on function public.tindaklanjut_delete(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.tindaklanjut_delete(jsonb) to authenticated;

create function public.komentar_create(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_surat text := bk.rapi(p->>'surat_id');
  v_isi text := bk.rapi(p->>'isi');
  k bk.komentar;
begin
  if v_surat = '' then perform bk.galat('VALIDATION', 'ID dokumen wajib diisi.'); end if;
  if v_isi = '' then perform bk.galat('VALIDATION', 'Komentar tidak boleh kosong.'); end if;
  perform bk.kunci_surat(v_surat);

  insert into bk.komentar (surat_id, isi, created_by, updated_by, updated_at)
  values (v_surat, v_isi, saya.id, saya.id, bk.sekarang()) returning * into k;

  perform bk.catat_log(saya.id, 'create', 'Komentar', k.id, jsonb_build_object('surat_id', v_surat)::text);
  return jsonb_build_object('item', jsonb_build_object(
    'id', k.id, 'surat_id', k.surat_id, 'isi', k.isi, 'created_at', bk.waktu(k.created_at),
    'created_by', k.created_by, 'created_by_nama', saya.nama));
end $$;
revoke execute on function public.komentar_create(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.komentar_create(jsonb) to authenticated;

create function public.komentar_delete(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_id text := bk.rapi(p->>'id');
  k bk.komentar;
begin
  if v_id = '' then perform bk.galat('VALIDATION', 'ID komentar wajib diisi.'); end if;
  select * into k from bk.komentar x where x.id = v_id and not x.deleted for update;
  if not found then perform bk.galat('NOT_FOUND', 'Komentar tidak ditemukan.'); end if;
  if saya.role <> 'admin' and k.created_by <> saya.id then
    perform bk.galat('FORBIDDEN', 'Hanya pembuat komentar atau admin yang dapat menghapus komentar ini.');
  end if;

  update bk.komentar set deleted = true, updated_at = bk.sekarang(), updated_by = saya.id where id = v_id;
  perform bk.catat_log(saya.id, 'delete', 'Komentar', v_id, jsonb_build_object('surat_id', k.surat_id)::text);
  return jsonb_build_object('deleted', true, 'id', v_id);
end $$;
revoke execute on function public.komentar_delete(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.komentar_delete(jsonb) to authenticated;

-- Disposisi milik pemanggil. Kelompok: terlambat, mendekati (<= 3 hari), aktif, selesai.
create function public.tugas_list(jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saya bk.anggota := bk.saya();
  hari date := bk.hari_ini();
begin
  return jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', d.id, 'surat_id', d.surat_id, 'surat_jenis', s.jenis, 'surat_nomor', s.nomor_surat,
          'surat_no_agenda', s.no_agenda, 'surat_perihal', s.perihal,
          'surat_sifat', coalesce(nullif(s.sifat, ''), 'Biasa'), 'surat_asal_tujuan', s.asal_tujuan,
          'instruksi', d.instruksi, 'catatan', d.catatan, 'deadline', bk.tgl(d.deadline),
          'status', coalesce(nullif(d.status, ''), 'belum_dikerjakan'), 'selesai_at', bk.waktu(d.selesai_at),
          'created_at', bk.waktu(d.created_at), 'created_by', d.created_by,
          'created_by_nama', bk.nama_pengguna(d.created_by),
          'kelompok', g.kelompok, 'terlambat', g.kelompok = 'terlambat'
        )
        -- Deadline paling dekat di atas; tanpa deadline di bawah, yang terbaru dulu.
        order by d.deadline nulls last,
                 case when d.deadline is null then date_trunc('second', d.created_at) end desc, d.urut)
        from bk.disposisi d
        join bk.surat s on s.id = d.surat_id and not s.deleted
        cross join lateral (select case
            when d.status = 'selesai' then 'selesai'
            when d.deadline is null then 'aktif'
            when d.deadline < hari then 'terlambat'
            when d.deadline - hari <= 3 then 'mendekati'
            else 'aktif' end as kelompok) g
       where d.penerima_id = saya.id and not d.deleted), '[]'::jsonb),
    'hari_ini', bk.tgl(hari));
end $$;
revoke execute on function public.tugas_list(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.tugas_list(jsonb) to authenticated;
