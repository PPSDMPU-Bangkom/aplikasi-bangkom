-- Tiruan peran dan auth.jwt() Supabase untuk tes lokal (PGlite). TIDAK diterapkan ke Supabase.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role supabase_auth_admin nologin;

create schema auth;
create function auth.jwt() returns jsonb language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;

grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role, supabase_auth_admin;

-- Meniru bawaan Supabase: fungsi baru di public otomatis bisa dipanggil semua peran API.
-- Tanpa ini tes hak panggil akan lolos padahal di Supabase asli fungsinya terbuka.
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
