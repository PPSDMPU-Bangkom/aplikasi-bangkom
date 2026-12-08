-- Absensi / rencana kehadiran. Aturan dan pesan sama dengan backend/Absensi.js.
-- Satu baris per orang per tanggal. Keterangan dan bukti HANYA untuk pemilik data dan admin.
-- File bukti yang dilepas tidak diurus di sini; pengarsipannya tugas Apps Script (lihat bk.berkas nanti).

create function bk.boleh_ubah_absensi(v_user text, saya bk.anggota) returns boolean language sql stable set search_path = '' as
$$ select coalesce(saya.role = 'admin' or v_user = saya.id, false) $$;

create function bk.json_absensi(r bk.absensi, saya bk.anggota) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
      'id', r.id, 'user_id', r.user_id, 'user_nama', bk.nama_pengguna(r.user_id),
      'tanggal', bk.tgl(r.tanggal), 'status', r.status,
      'jenis_cuti', case when r.status = 'Cuti' then r.jenis_cuti else '' end,
      'updated_at', bk.waktu(r.updated_at), 'updated_by', r.updated_by,
      'updated_by_nama', case when r.updated_by <> '' then bk.nama_pengguna(r.updated_by) else '' end,
      -- Yang boleh melihat bagian pribadi = yang boleh mengubah: pemilik dan admin.
      'can_view_private', bk.boleh_ubah_absensi(r.user_id, saya),
      'can_edit', bk.boleh_ubah_absensi(r.user_id, saya))
    || case when bk.boleh_ubah_absensi(r.user_id, saya) then jsonb_build_object(
      'keterangan', r.keterangan,
      'bukti', case when r.bukti_file_id <> '' then jsonb_build_object(
        'drive_file_id', r.bukti_file_id,
        'nama', coalesce(nullif(r.bukti_nama, ''), 'Bukti Absensi'),
        'mime', coalesce(nullif(r.bukti_mime, ''), 'application/octet-stream'),
        'ukuran', coalesce(r.bukti_ukuran, 0)) end)
    else '{}'::jsonb end
$$;

-- Port expandAbsensiDates: rentang -> daftar tanggal, melewati akhir pekan dan hari libur.
create function bk.rentang_tanggal(mulai text, selesai text, hari_minggu jsonb, v_status text, termasuk_libur boolean,
                                   out tanggal date[], out dilewati int)
language plpgsql stable set search_path = '' as $$
declare
  akhir text := coalesce(nullif(bk.rapi(selesai), ''), mulai);
  boleh_libur boolean := coalesce(termasuk_libur, false) and v_status in ('Dinas Luar', 'Tugas Belajar');
  hari_set numeric[];
  d date;
begin
  if not bk.tgl_sah(mulai) then perform bk.galat('VALIDATION', 'Tanggal mulai wajib diisi dengan format YYYY-MM-DD.'); end if;
  if not bk.tgl_sah(akhir) then perform bk.galat('VALIDATION', 'Tanggal selesai tidak valid (format YYYY-MM-DD).'); end if;
  if akhir::date < mulai::date then perform bk.galat('VALIDATION', 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.'); end if;
  if akhir::date - mulai::date + 1 > 366 then
    perform bk.galat('VALIDATION', 'Rentang tanggal maksimal 366 hari dalam satu kali pengisian.');
  end if;

  -- Pilihan hari 0 (Minggu) .. 6 (Sabtu); kosong = semua hari.
  if jsonb_typeof(hari_minggu) = 'array' then
    select array_agg(bk.angka(e)) into hari_set from jsonb_array_elements(hari_minggu) e where bk.angka(e) between 0 and 6;
  end if;

  tanggal := '{}';
  dilewati := 0;
  for d in select g::date from generate_series(mulai::date, akhir::date, interval '1 day') g loop
    if hari_set is null or extract(dow from d) = any(hari_set) then
      if boleh_libur or bk.hari_kerja(d) then tanggal := tanggal || d;
      else dilewati := dilewati + 1;
      end if;
    end if;
  end loop;
end $$;

create function public.absensi_list(jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_bulan text := bk.rapi(coalesce(nullif(p->>'bulan', ''), to_char(bk.hari_ini(), 'YYYY-MM')));
  v_tahun int;
  tim jsonb := '[]'::jsonb;
  a bk.anggota;
begin
  -- Tahun dibatasi karena saldo dihitung berantai dari tahun ke tahun.
  if v_bulan !~ '^\d{4}-\d{2}$' or left(v_bulan, 4)::int > 2100 then
    perform bk.galat('VALIDATION', 'Format bulan harus YYYY-MM.');
  end if;
  v_tahun := left(v_bulan, 4)::int;

  if saya.role = 'admin' then
    for a in select * from bk.anggota x where not x.deleted and x.aktif order by date_trunc('second', x.created_at), x.urut loop
      tim := tim || jsonb_build_array(bk.saldo_cuti_user(a.id, v_tahun) || jsonb_build_object('user_nama', a.nama));
    end loop;
  end if;

  return jsonb_build_object(
    'bulan', v_bulan,
    'tahun', v_tahun,
    'hari_ini', bk.tgl(bk.hari_ini()),
    -- Anggota aktif, plus yang nonaktif tetapi punya catatan di bulan ini.
    'anggota', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'nama', x.nama, 'role', x.role, 'aktif', x.aktif)
                       order by date_trunc('second', x.created_at), x.urut)
        from bk.anggota x
       where not x.deleted and (x.aktif or exists (
         select 1 from bk.absensi r where r.user_id = x.id and not r.deleted and left(bk.tgl(r.tanggal), 7) = v_bulan))), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(bk.json_absensi(r, saya)
                       order by r.tanggal, bk.nama_pengguna(r.user_id) collate "und-x-icu", date_trunc('second', r.created_at), r.urut)
        from bk.absensi r where not r.deleted and left(bk.tgl(r.tanggal), 7) = v_bulan), '[]'::jsonb),
    -- Bentuk baris sheet lama: semua kolom sebagai teks.
    'hari_libur', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', h.id, 'created_at', bk.waktu(h.created_at), 'created_by', h.created_by,
               'updated_at', bk.waktu(h.updated_at), 'updated_by', h.updated_by, 'deleted', 'false',
               'tanggal', bk.tgl(h.tanggal), 'nama', h.nama, 'jenis', h.jenis)
             order by h.tanggal, date_trunc('second', h.created_at), h.urut)
        from bk.hari_libur h where not h.deleted and left(bk.tgl(h.tanggal), 7) = v_bulan), '[]'::jsonb),
    'saldo_saya', bk.saldo_cuti_user(saya.id, v_tahun),
    'saldo_tim', tim,
    'pengaturan', bk.pengaturan_absensi());
end $$;
revoke execute on function public.absensi_list(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.absensi_list(jsonb) to authenticated;

-- Simpan satu tanggal atau satu rentang.
create function public.absensi_save(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  v_user text := bk.rapi(coalesce(nullif(p->>'user_id', ''), saya.id));
  v_status text := bk.rapi(p->>'status');
  v_jenis text := '';
  v_ket text := bk.rapi(p->>'keterangan');
  v_mulai text := bk.rapi(coalesce(nullif(p->>'tanggal_mulai', ''), p->>'tanggal'));
  v_selesai text;
  v_hapus boolean := bk.benar(p->'hapus_bukti');
  v_oleh_admin boolean;
  v_nama text;
  r record;
  d date;
  baris bk.absensi;
  ada boolean;
  diubah bk.absensi[] := '{}';
  dibuat bk.absensi[] := '{}';
  semua bk.absensi[];
  lewat boolean := false;
  saldo jsonb := '{}'::jsonb;
  s jsonb;
  peringatan text[] := '{}';
  v_tahun int;
begin
  v_selesai := bk.rapi(coalesce(nullif(p->>'tanggal_selesai', ''), v_mulai));
  if v_status = 'Cuti' then v_jenis := bk.rapi(p->>'jenis_cuti'); end if;

  if not bk.boleh_ubah_absensi(v_user, saya) then
    perform bk.galat('FORBIDDEN', 'Anda hanya dapat mengisi atau mengubah rencana kehadiran milik sendiri.');
  end if;
  if v_status not in ('WFO', 'WFH', 'Cuti', 'Sakit', 'Dinas Luar', 'Tugas Belajar') then
    perform bk.galat('VALIDATION', 'Status kehadiran tidak valid.');
  end if;
  if v_status = 'Cuti' and v_jenis not in ('Tahunan', 'Besar', 'Sakit', 'Melahirkan', 'Alasan Penting', 'Di Luar Tanggungan Negara') then
    perform bk.galat('VALIDATION', 'Pilih jenis cuti yang valid.');
  end if;

  -- Kunci baris anggotanya supaya simpanan untuk orang yang sama antre.
  select a.nama into v_nama from bk.anggota a where a.id = v_user and not a.deleted for no key update;
  if not found then perform bk.galat('NOT_FOUND', 'Anggota tidak ditemukan.'); end if;

  select * into r from bk.rentang_tanggal(v_mulai, v_selesai, p->'hari_minggu', v_status, bk.benar(p->'termasuk_hari_libur'));
  if cardinality(r.tanggal) = 0 then
    if v_status in ('Dinas Luar', 'Tugas Belajar') and r.dilewati > 0 then
      perform bk.galat('VALIDATION', 'Tidak ada hari kerja pada tanggal yang dipilih. Centang "Termasuk hari libur" jika tetap ingin menyimpannya.');
    end if;
    perform bk.galat('VALIDATION', 'Tidak ada hari kerja yang cocok pada tanggal atau rentang yang dipilih.');
  end if;

  foreach d in array r.tanggal loop
    lewat := lewat or d < bk.hari_ini();
    ada := exists (select 1 from bk.absensi x where x.user_id = v_user and x.tanggal = d and not x.deleted);
    insert into bk.absensi as x (user_id, tanggal, status, jenis_cuti, keterangan, created_by, updated_by, updated_at)
    values (v_user, d, v_status, v_jenis, v_ket, saya.id, saya.id, bk.sekarang())
    on conflict (user_id, tanggal) where not deleted do update set
      status = excluded.status, jenis_cuti = excluded.jenis_cuti, keterangan = excluded.keterangan,
      bukti_file_id = case when v_hapus then '' else x.bukti_file_id end,
      bukti_nama = case when v_hapus then '' else x.bukti_nama end,
      bukti_mime = case when v_hapus then '' else x.bukti_mime end,
      bukti_ukuran = case when v_hapus then null else x.bukti_ukuran end,
      updated_at = excluded.updated_at, updated_by = excluded.updated_by
    returning * into baris;
    if ada then diubah := diubah || baris; else dibuat := dibuat || baris; end if;
  end loop;
  semua := diubah || dibuat; -- urutan jawaban lama: yang diperbarui dulu, lalu yang baru

  v_oleh_admin := saya.id <> v_user;
  perform bk.catat_log(saya.id,
    case when cardinality(diubah) > 0 and cardinality(dibuat) = 0 then 'update' else 'save' end,
    'Absensi', (semua[1]).id,
    jsonb_build_object(
      'target_user_id', v_user, 'target_user_nama', v_nama, 'oleh_admin', v_oleh_admin,
      'tanggal_mulai', bk.tgl(r.tanggal[1]), 'tanggal_selesai', bk.tgl(r.tanggal[cardinality(r.tanggal)]),
      'jumlah_tanggal', cardinality(r.tanggal), 'dibuat', cardinality(dibuat), 'diperbarui', cardinality(diubah),
      'status', v_status, 'jenis_cuti', v_jenis, 'tanggal_lewat', lewat)::text);

  -- Saldo tahun-tahun yang tersentuh, untuk peringatan.
  for v_tahun in select distinct extract(year from t)::int from unnest(r.tanggal) t order by 1 loop
    s := bk.saldo_cuti_user(v_user, v_tahun);
    saldo := saldo || jsonb_build_object(v_tahun::text, s);
    if v_status = 'Cuti' and v_jenis = 'Tahunan' and (s->>'sisa')::numeric < 0 then
      peringatan := peringatan || ('Peringatan: Sisa saldo Cuti Tahunan ' || v_tahun || ' '
        || case when v_oleh_admin then v_nama else 'Anda' end
        || ' tidak mencukupi (menjadi ' || (s->>'sisa') || ' hari). Data tetap disimpan.');
    end if;
  end loop;

  return jsonb_build_object(
    'saved_count', cardinality(semua),
    'created_count', cardinality(dibuat),
    'updated_count', cardinality(diubah),
    'skipped_non_working', r.dilewati,
    'ids', (select jsonb_agg((semua[i]).id order by i) from generate_subscripts(semua, 1) i),
    'items', (select jsonb_agg(bk.json_absensi(semua[i], saya) order by i) from generate_subscripts(semua, 1) i),
    'saldo', saldo,
    'warning', array_to_string(peringatan, ' '));
end $$;
revoke execute on function public.absensi_save(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.absensi_save(jsonb) to authenticated;

-- Soft delete: tanggal itu kembali "Belum diisi".
create function public.absensi_delete(jsonb) returns jsonb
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
    perform bk.galat('FORBIDDEN', 'Anda hanya dapat menghapus rencana kehadiran milik sendiri.');
  end if;

  update bk.absensi set deleted = true, updated_at = bk.sekarang(), updated_by = saya.id where id = v_id;
  perform bk.catat_log(saya.id, 'delete', 'Absensi', v_id, jsonb_build_object(
    'target_user_id', r.user_id, 'oleh_admin', saya.id <> r.user_id, 'tanggal', bk.tgl(r.tanggal),
    'status_lama', r.status, 'tanggal_lewat', r.tanggal < bk.hari_ini())::text);
  return jsonb_build_object('deleted', true, 'id', v_id, 'warning', '');
end $$;
revoke execute on function public.absensi_delete(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.absensi_delete(jsonb) to authenticated;

create function public.absensi_deletebukti(jsonb) returns jsonb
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
    perform bk.galat('FORBIDDEN', 'Anda tidak berhak menghapus bukti milik anggota lain.');
  end if;

  if r.bukti_file_id <> '' then
    update bk.absensi set bukti_file_id = '', bukti_nama = '', bukti_mime = '', bukti_ukuran = null,
           updated_at = bk.sekarang(), updated_by = saya.id
     where id = v_id;
    perform bk.catat_log(saya.id, 'delete_bukti', 'Absensi', v_id, jsonb_build_object(
      'target_user_id', r.user_id, 'oleh_admin', saya.id <> r.user_id, 'tanggal', bk.tgl(r.tanggal))::text);
  end if;
  return jsonb_build_object('deleted', true, 'id', v_id, 'warning', '');
end $$;
revoke execute on function public.absensi_deletebukti(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.absensi_deletebukti(jsonb) to authenticated;
