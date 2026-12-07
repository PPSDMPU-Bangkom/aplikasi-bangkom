-- Fase 3 (bagian 3): antrean email di atas bk.notifikasi, pengingat tenggat, dan pengaturan di Profil.

-- Baris lama diberi 'lewati' supaya pemasangan pertama tidak mengirim email susulan.
alter table bk.notifikasi
  add column email text not null default 'lewati'
    check (email in ('menunggu', 'sedang_kirim', 'terkirim', 'gagal', 'lewati')),
  add column kunci text unique; -- mencegah pengingat yang sama dua kali sehari
alter table bk.notifikasi alter column email set default 'menunggu';

-- Dijalankan tiap pagi: H-3, H-1, hari pertama terlambat, lalu tiap Senin.
create function public.email_pengingat(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  hari date := bk.hari_ini();
  jumlah int;
begin
  insert into bk.notifikasi (user_id, jenis, judul, pesan, tautan, kunci)
  select a.id, 'pengingat_deadline',
         case d.deadline - hari when 3 then 'Tenggat 3 hari lagi' when 1 then 'Tenggat besok'
              else 'Terlambat ' || (hari - d.deadline) || ' hari' end
           || ': ' || left(coalesce(nullif(s.perihal, ''), s.nomor_surat), 120),
         left(d.instruksi, 140), '/persuratan/' || s.id, d.id || ':' || hari
    from bk.disposisi d
    join bk.surat s on s.id = d.surat_id and not s.deleted
    join bk.anggota a on a.id = d.penerima_id and a.aktif and not a.deleted
   where not d.deleted and d.status <> 'selesai'
     and (d.deadline - hari in (3, 1, -1) or (d.deadline < hari and extract(isodow from hari) = 1))
  on conflict (kunci) do nothing;
  get diagnostics jumlah = row_count;
  return jsonb_build_object('dibuat', jumlah);
end $$;
revoke execute on function public.email_pengingat(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.email_pengingat(jsonb) to service_role;

-- Mengambil paket per penerima dan menandainya, jadi tidak ada email yang terkirim dua kali.
-- batas = jumlah penerima (= jatah kuota email).
create function public.email_ambil(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  hasil jsonb;
begin
  -- Dimatikan di Profil, anggota nonaktif, atau sudah basi: tidak dikirim.
  update bk.notifikasi n set email = 'lewati'
    from bk.anggota a
   where a.id = n.user_id and n.email = 'menunggu'
     and (not a.aktif or a.deleted or n.deleted
          or n.created_at < bk.sekarang() - interval '3 days'
          or a.pref_email->>(case n.jenis when 'laporan_baru' then 'komentar_baru' else n.jenis end) = 'false');

  with orang as (
    select user_id from bk.notifikasi where email = 'menunggu'
     group by user_id order by min(urut) limit greatest(coalesce(($1->>'batas')::int, 0), 0)
  ), diambil as (
    update bk.notifikasi set email = 'sedang_kirim'
     where id in (select n.id from bk.notifikasi n
                   where n.email = 'menunggu' and n.user_id in (select user_id from orang)
                     for update skip locked)
    returning id, user_id, urut, judul, pesan, tautan
  )
  select jsonb_agg(p.paket order by p.pertama) into hasil
    from (
      select min(x.urut) as pertama,
             jsonb_build_object('user_id', a.id, 'nama', a.nama, 'email', a.email,
               'items', jsonb_agg(jsonb_build_object('id', x.id, 'judul', x.judul, 'pesan', x.pesan,
                                                     'tautan', x.tautan) order by x.urut)) as paket
        from diambil x join bk.anggota a on a.id = x.user_id
       group by a.id
    ) p;
  return jsonb_build_object('penerima', coalesce(hasil, '[]'::jsonb));
end $$;
revoke execute on function public.email_ambil(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.email_ambil(jsonb) to service_role;

create function public.email_lapor(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update bk.notifikasi
     set email = case when coalesce($1->'terkirim', '[]'::jsonb) ? id then 'terkirim' else 'gagal' end
   where email = 'sedang_kirim'
     and (coalesce($1->'terkirim', '[]'::jsonb) ? id or coalesce($1->'gagal', '[]'::jsonb) ? id);
  return '{}'::jsonb;
end $$;
revoke execute on function public.email_lapor(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.email_lapor(jsonb) to service_role;

create function public.profil_updateprefemail(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saya bk.anggota := bk.saya();
  pref jsonb := $1->'pref_email';
begin
  if jsonb_typeof(pref) is distinct from 'object' or pref = '{}'::jsonb
     or exists (select 1 from jsonb_each(pref) e
                 where e.key not in ('disposisi_baru', 'pengingat_deadline', 'komentar_baru')
                    or jsonb_typeof(e.value) <> 'boolean') then
    perform bk.galat('VALIDATION', 'Pengaturan email tidak valid.');
  end if;
  update bk.anggota set pref_email = coalesce(pref_email, '{}'::jsonb) || pref,
         updated_at = bk.sekarang(), updated_by = saya.id
   where id = saya.id returning * into saya;
  return jsonb_build_object('user', bk.json_pengguna(saya));
end $$;
revoke execute on function public.profil_updateprefemail(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.profil_updateprefemail(jsonb) to authenticated;
