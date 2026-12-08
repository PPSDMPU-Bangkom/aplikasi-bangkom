-- Fase 3 (bagian 2): rekap kinerja tim di Beranda.
-- Kartu ringkasan dan kehadiran hari ini memakai surat_list, tugas_list, dan absensi_list yang sudah ada.

-- Periode = kapan disposisi dibuat (WIB). bulan 0 = sepanjang tahun. Tanpa isian = bulan ini.
create function public.kinerja_list(jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
  hari date := bk.hari_ini();
  t_tahun text := coalesce(p->>'tahun', extract(year from hari)::text);
  t_bulan text := coalesce(p->>'bulan', extract(month from hari)::text);
  awal date;
  akhir date;
begin
  if t_tahun !~ '^20\d\d$' then perform bk.galat('VALIDATION', 'Tahun tidak valid.'); end if;
  if t_bulan !~ '^([0-9]|1[0-2])$' then perform bk.galat('VALIDATION', 'Bulan tidak valid.'); end if;
  awal := make_date(t_tahun::int, greatest(t_bulan::int, 1), 1);
  akhir := awal + case when t_bulan::int = 0 then interval '1 year' else interval '1 month' end;

  return jsonb_build_object(
    'tahun', t_tahun::int,
    'bulan', t_bulan::int,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'nama', a.nama, 'aktif', r.aktif, 'terlambat', r.terlambat,
               'selesai', r.selesai, 'rata_hari', r.rata_hari)
             order by date_trunc('second', a.created_at), a.urut)
        from bk.anggota a
        cross join lateral (
          select count(*) filter (where d.status <> 'selesai') as aktif,
                 count(*) filter (where d.status <> 'selesai' and d.deadline < hari) as terlambat,
                 count(*) filter (where d.status = 'selesai') as selesai,
                 round(avg((d.selesai_at at time zone 'Asia/Jakarta')::date
                           - (d.created_at at time zone 'Asia/Jakarta')::date)
                       filter (where d.status = 'selesai'), 1) as rata_hari
            from bk.disposisi d
            join bk.surat s on s.id = d.surat_id and not s.deleted
           where d.penerima_id = a.id and not d.deleted
             and (d.created_at at time zone 'Asia/Jakarta') >= awal
             and (d.created_at at time zone 'Asia/Jakarta') < akhir
        ) r
       where a.aktif and not a.deleted), '[]'::jsonb));
end $$;
revoke execute on function public.kinerja_list(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.kinerja_list(jsonb) to authenticated;
