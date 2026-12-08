-- Login Google, batas sesi 7 hari, penjaga pendaftaran, dan auth.login / auth.me.
-- Pesan galat sama dengan backend lama (backend/Auth.js).

-- Pemanggil menurut JWT: login Google, terdaftar, aktif, tidak dihapus. Dicek di SETIAP permintaan.
create function bk.anggota_jwt() returns bk.anggota language plpgsql stable set search_path = '' as $$
declare
  j jsonb := auth.jwt();
  a bk.anggota;
begin
  if coalesce(j->'app_metadata'->>'provider', '') <> 'google' then
    perform bk.galat('UNAUTHORIZED', 'Masuk harus memakai akun Google.');
  end if;
  select * into a from bk.anggota x where lower(x.email) = lower(j->>'email') and not x.deleted limit 1;
  if not found then
    perform bk.galat('UNAUTHORIZED', 'Akun Anda belum terdaftar, hubungi admin Bangkom.');
  end if;
  if not a.aktif then
    perform bk.galat('UNAUTHORIZED', 'Akun Anda sedang dinonaktifkan, hubungi admin Bangkom.');
  end if;
  return a;
end $$;

-- Dipanggil di awal setiap fungsi API: anggota sah DAN sesinya belum lewat 7 hari.
create function bk.saya() returns bk.anggota language plpgsql stable set search_path = '' as $$
declare
  a bk.anggota := bk.anggota_jwt();
  mulai timestamptz;
begin
  select s.dibuat into mulai from bk.sesi_login s
   where s.session_id = auth.jwt()->>'session_id' and s.anggota_id = a.id;
  if mulai is null or mulai + interval '7 days' <= bk.sekarang() then
    perform bk.galat('UNAUTHORIZED', 'Sesi Anda telah berakhir. Silakan masuk kembali.');
  end if;
  return a;
end $$;

create function bk.wajib_admin(a bk.anggota) returns void language plpgsql set search_path = '' as $$
begin
  if a.role is distinct from 'admin' then
    perform bk.galat('FORBIDDEN', 'Anda tidak memiliki hak akses untuk tindakan ini.');
  end if;
end $$;

-- Sama dengan toPublicUser() lama.
create function bk.json_pengguna(a bk.anggota) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'nama', a.nama, 'email', a.email, 'role', a.role, 'aktif', a.aktif,
    'foto_url', a.foto_url, 'pref_email', coalesce(a.pref_email, '{}'::jsonb),
    'created_at', bk.waktu(a.created_at), 'updated_at', bk.waktu(a.updated_at))
$$;

-- Dipanggil sekali setelah login Google: mencatat awal sesi dan log masuk.
create function public.auth_login(jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a bk.anggota := bk.anggota_jwt();
  sid text := auth.jwt()->>'session_id';
  foto text;
begin
  if coalesce(sid, '') = '' then
    perform bk.galat('UNAUTHORIZED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;
  -- do nothing: login ulang di sesi yang sama tidak memperpanjang 7 hari.
  insert into bk.sesi_login (session_id, anggota_id) values (sid, a.id) on conflict (session_id) do nothing;
  perform bk.saya();

  -- user_metadata bisa diubah pengguna sendiri, jadi hanya alamat foto Google yang diterima.
  foto := coalesce(auth.jwt()->'user_metadata'->>'avatar_url', auth.jwt()->'user_metadata'->>'picture', '');
  if foto ~ '^https://[a-z0-9-]+\.googleusercontent\.com/' and foto <> a.foto_url then
    update bk.anggota set foto_url = foto, updated_at = bk.sekarang(), updated_by = a.id
     where id = a.id returning * into a;
  end if;

  perform bk.catat_log(a.id, 'login', 'Users', a.id, 'Masuk ke aplikasi');
  return jsonb_build_object('user', bk.json_pengguna(a));
end $$;
revoke execute on function public.auth_login(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.auth_login(jsonb) to authenticated;

create function public.auth_me(jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saya bk.anggota := bk.saya();
begin
  return jsonb_build_object(
    'user', bk.json_pengguna(saya),
    'session_exp', (select (extract(epoch from s.dibuat + interval '7 days') * 1000)::bigint
                      from bk.sesi_login s where s.session_id = auth.jwt()->>'session_id'));
end $$;
revoke execute on function public.auth_me(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.auth_me(jsonb) to authenticated;

-- Hook "Before User Created": akun Supabase hanya dibuat untuk anggota aktif.
create function public.hook_sebelum_user_dibuat(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from bk.anggota a
              where lower(a.email) = lower(event->'user'->>'email') and a.aktif and not a.deleted) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Email ini belum terdaftar sebagai anggota Bangkom. Hubungi admin.'));
end $$;
revoke execute on function public.hook_sebelum_user_dibuat(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.hook_sebelum_user_dibuat(jsonb) to supabase_auth_admin;
