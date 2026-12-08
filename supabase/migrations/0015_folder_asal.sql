-- Folder Drive asal setiap file yang masuk Arsip, supaya pemulihan mengembalikannya ke tempat semula.
alter table bk.berkas add column folder_asal text;

create or replace function public.berkas_tugas(jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'arsip', coalesce((select jsonb_agg(jsonb_build_object('drive_file_id', b.drive_file_id) order by b.dibuat)
      from bk.berkas b where b.diarsip_at is null and not bk.masih_dipakai(b.drive_file_id)), '[]'::jsonb),
    'kembali', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'drive_file_id', b.drive_file_id, 'folder_asal', b.folder_asal)) order by b.dibuat)
      from bk.berkas b where b.diarsip_at is not null and b.jenis <> 'bukti' and bk.masih_dipakai(b.drive_file_id)), '[]'::jsonb))
$$;

create or replace function public.berkas_tandai_arsip(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  update bk.berkas set diarsip_at = bk.sekarang(), folder_asal = coalesce($1->'asal'->>drive_file_id, folder_asal)
   where diarsip_at is null and drive_file_id in (
     select jsonb_array_elements_text(case when jsonb_typeof($1->'ids') = 'array' then $1->'ids' else '[]'::jsonb end));
  get diagnostics n = row_count;
  update bk.berkas set diarsip_at = null
   where drive_file_id in (
     select jsonb_array_elements_text(case when jsonb_typeof($1->'kembali') = 'array' then $1->'kembali' else '[]'::jsonb end));
  return jsonb_build_object('jumlah', n);
end $$;
