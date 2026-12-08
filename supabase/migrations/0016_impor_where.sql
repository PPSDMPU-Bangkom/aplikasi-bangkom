-- Supabase menolak DELETE tanpa WHERE lewat API, sehingga impor Spreadsheet dan pemulihan cadangan gagal.
do $$
declare
  isi text := pg_get_functiondef('bk.impor(jsonb)'::regprocedure);
  cari constant text := $s$'delete from bk.%I'$s$;
begin
  if position(cari in isi) = 0 then raise exception 'Potongan tidak ditemukan di bk.impor'; end if;
  execute replace(isi, cari, $s$'delete from bk.%I where true'$s$);
end $$;
