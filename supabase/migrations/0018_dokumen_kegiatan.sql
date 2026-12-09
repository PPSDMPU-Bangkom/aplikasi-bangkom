-- Dokumen kegiatan: tiap file kegiatan punya jenis (Notulen, Daftar Hadir, Tanda Terima, Dokumentasi, Lainnya),
-- dan satu daftar gabungan dari semua kegiatan. Jenis disimpan di dalam entri file_ids, jadi tidak ada kolom baru
-- dan file lama tetap utuh (jenisnya dikira dari tipe file: gambar = Dokumentasi, selain itu = Lainnya).

do $$
declare
  isi text := pg_get_functiondef('public.agenda_catatfile(jsonb)'::regprocedure);
  cari text := $s$'oleh', $1->>'oleh');$s$;
begin
  if position(cari in isi) = 0 then raise exception 'Potongan tidak ditemukan di agenda_catatfile'; end if;
  execute replace(isi, cari, $s$'oleh', $1->>'oleh',
    'kategori', case when $1->>'kategori' in ('Notulen', 'Daftar Hadir', 'Tanda Terima', 'Dokumentasi', 'Lainnya')
                     then $1->>'kategori' else '' end);$s$);
end $$;

create function public.dokumenkegiatan_list(jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saya bk.anggota := bk.saya();
begin
  return jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', f.e->>'id', 'drive_file_id', f.e->>'drive_file_id', 'nama', f.e->>'nama',
             'mime', coalesce(f.e->>'mime', ''), 'ukuran', coalesce((f.e->>'ukuran')::bigint, 0),
             'kategori', coalesce(nullif(f.e->>'kategori', ''), case when coalesce(f.e->>'mime', '') like 'image/%' then 'Dokumentasi' else 'Lainnya' end),
             'agenda_id', a.id, 'judul', a.judul, 'tanggal', bk.tgl(a.tanggal_mulai),
             'oleh_nama', case when coalesce(f.e->>'oleh', '') = '' then '' else bk.nama_pengguna(f.e->>'oleh') end)
           order by a.tanggal_mulai desc, a.urut desc, f.n)
      from bk.agenda a
      cross join lateral jsonb_array_elements(a.file_ids) with ordinality f(e, n)
     where not a.deleted), '[]'::jsonb));
end $$;
revoke execute on function public.dokumenkegiatan_list(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.dokumenkegiatan_list(jsonb) to authenticated;
