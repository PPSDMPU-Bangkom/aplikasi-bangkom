# Pindah ke Supabase: Rencana Kerja

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Data dan aturan Aplikasi Bangkom pindah dari Apps Script + Spreadsheet ke fungsi database Supabase (target < 0,5 dtk per aksi), file tetap di Google Drive, tampilan nyaris tidak berubah.

**Architecture:** Tabel di skema privat `bk` (tidak terbuka ke API). Setiap aksi lama (`surat.list`) menjadi satu fungsi `public.surat_list(jsonb) returns jsonb` (`security definer`, cek pemanggil di awal) yang dipanggil tampilan lewat `supabase.rpc`, dengan keluaran identik dengan backend lama (dibuktikan uji pembanding). Unggah, arsip, akses Drive, cadangan, dan pindah data ditangani Apps Script ramping di folder `berkas/`, yang mencatat ke database memakai kunci rahasia dari Script Properties.

**Tech Stack:** Supabase (Postgres 17, PostgREST, Auth Google ID token, Before User Created hook), plpgsql, `@supabase/supabase-js` 2.x, PGlite 0.6.2 untuk tes lokal, `node --test`, Vite + React 18, Google Apps Script (clasp 3.4.1).

**Spec:** `docs/RENCANA-PINDAH-SUPABASE.md` (rancangan v2). Perilaku yang dipindah = kode di `backend/*.js`: kode lama adalah spesifikasi perilakunya.

## Global Constraints

- Spek: "Jangan pernah menaruh secret/kunci rahasia di frontend atau repo. OAuth Client ID boleh (memang publik)". Kunci *publishable* Supabase boleh di `frontend/src/config.js`; kunci *secret* hanya di Script Properties, ditempel user.
- Spek: whitelist email + status aktif dicek **di setiap request**; "Jangan percaya data user dari frontend". Ditambah keputusan user: sesi berlaku 7 hari.
- Spek: "Hapus data = **soft delete** (bisa dipulihkan admin), file Drive dipindah ke folder arsip, tidak langsung dihapus permanen."
- User: semua file di satu folder Drive "Aplikasi Bangkom", tidak dicampur. Uji coba di folder terpisah "Aplikasi Bangkom - Uji Coba" (dihapus setelah pindah).
- Nama dan email anggota asli tidak masuk repo publik. Data tes memakai nama palsu dan email `@example.test`.
- Zona waktu bisnis Asia/Jakarta. Logika tidak pernah memakai `now()`/`current_date` langsung, selalu `bk.sekarang()`/`bk.hari_ini()`.
- Rp0: Supabase Free (maks 2 proyek: `bangkom-uji-coba` ref `bmgnrpvehrxnsjyspgzz`, dan proyek asli di Task 16).
- Kerja di cabang `pindah-supabase`. Situs asli (`main`) tidak tersentuh sampai Task 16. Tidak push, tayang, atau membuat proyek tanpa izin user di chat.
- Claude tidak mengisi kolom password atau kunci rahasia, dan tidak mengklik layar persetujuan/izin (consent): itu tugas user.
- CLAUDE.md: skill `ponytail` (full); komentar kode secukupnya; `SETUP.md` Bahasa Indonesia, langkah demi langkah. Setiap perubahan tampilan wajib memakai skill desain proyek dan dicek dengan `playwright-cli`.
- Versi dikunci: `@electric-sql/pglite` `0.6.2`; `@supabase/supabase-js` dipasang dengan `--save-exact`.
- Pesan commit diakhiri baris `Co-Authored-By` sesuai model yang mengerjakan.
- `backend/` dan tes lamanya **tidak diubah**: tetap jadi pembanding dan jalan mundur. `npm test` di akar repo harus selalu hijau.

## Review Focus

1. **Bentuk data berbeda dari backend lama** (`null` vs `''`, angka vs teks, `'true'` vs `true`, urutan baris): halaman kosong atau error. Dijaga uji pembanding Task 5, dengan seed yang punya baris berisi semua kolom opsional kosong; tiap task menambah kasusnya.
2. **Impor data asli dari Spreadsheet** (`TRUE`/`true`, tanggal kosong, JSON berbentuk teks, baris tanpa id) gagal atau salah diam-diam di hari H. Dijaga tes impor Task 1 (nilai gaya Spreadsheet), tes Task 14 (seluruh seed teks lewat jalur Spreadsheet), dan gladi bersih Task 15.
3. **Pergantian hari WIB**: pukul 00.00–07.00 WIB masih "kemarin" di UTC, sehingga hari ini, terlambat, dan "tanggal lewat" bisa salah. Dijaga tes Task 1 (`hari_ini`), Task 7 (terlambat), Task 10 (tanggal lewat), semua pada `2026-12-07T17:30:00Z` = 00.30 WIB 8 Desember.
4. **Sesi di luar kebiasaan**: lewat 7 hari, login ulang di sesi yang sama, dinonaktifkan/dihapus/ganti email di tengah sesi, login bukan Google. Semua harus UNAUTHORIZED. Dijaga tes Task 2 dan Task 6.
5. **File nyasar**: Apps Script uji menulis ke folder asli, file yatim tertinggal di folder aktif saat pencatatan gagal, bukti yang diganti tidak diarsip. Dijaga tes Task 11 dan Task 12.

---

## Peta file

| File | Tugas |
|---|---|
| `package.json` (akar, baru) | devDependency PGlite, skrip `npm test` |
| `supabase/migrations/0001_fondasi.sql` … `0009_cadangan.sql` | Sumber kebenaran database, diterapkan berurutan lewat MCP `apply_migration` |
| `supabase/tests/stub-auth.sql` | Tiruan peran dan `auth.jwt()` Supabase, khusus PGlite |
| `tests/bantu/pg.js` | Buka database tes, panggil fungsi sebagai pengguna/peran tertentu |
| `tests/bantu/backendLama.js`, `tests/bantu/seed.js` | Backend lama di memori + seed bersama untuk uji pembanding |
| `tests/sql/*.test.js` | Tes aturan per area |
| `tests/paritas.test.js` | Uji pembanding lama vs baru + kelengkapan aksi |
| `tests/klien.test.js` | Tes `frontend/src/api/client.js` |
| `tests/berkas.test.js` | Tes Apps Script `berkas/` di sandbox `vm` |
| `berkas/*.js`, `berkas/appsscript.json` | Apps Script ramping: unggah, arsip, akses Drive, cadangan, pindah data |
| `frontend/src/api/supabase.js` (baru), `client.js`, `auth/AuthContext.jsx`, `auth/LoginPage.jsx`, `config.js`, `features/anggota/AnggotaPage.jsx` | Tampilan bicara ke Supabase |

## Kontrak bersama (dipakai semua task SQL)

**Nama.** `namaRpc(action) = action.replace('.', '_').toLowerCase()`. Contoh: `anggota.toggleActive` → `anggota_toggleactive`. Tabel: `Users`→`bk.anggota`, `Surat`→`bk.surat`, `SuratFile`→`bk.surat_file`, `Disposisi`→`bk.disposisi`, `TindakLanjut`→`bk.tindak_lanjut`, `Komentar`→`bk.komentar`, `Absensi`→`bk.absensi`, `SaldoCuti`→`bk.saldo_cuti`, `HariLibur`→`bk.hari_libur`, `LogAktivitas`→`bk.log_aktivitas`, `Pengaturan`→`bk.pengaturan`. Nama kolom **sama persis** dengan `DB_SCHEMAS` di `backend/Db.js`. Sheet fase berikutnya (Agenda, Notulen, Dokumen, Regulasi, Kontak, Notifikasi) tidak dibuat sekarang.

**Tipe kolom.** Kolom dasar semua tabel: `id text primary key default gen_random_uuid()::text`, `created_at timestamptz not null default bk.sekarang()`, `created_by text not null default ''`, `updated_at timestamptz`, `updated_by text not null default ''`, `deleted boolean not null default false`. Kolom teks: `text not null default ''`. Tanggal kalender (`tanggal*`, `deadline`): `date`. Waktu (`*_at`): `timestamptz`. Ya/tidak: `boolean not null default false`. Bilangan (`tahun`, `ukuran`, saldo): `integer`/`bigint`/`numeric` sesuai isi. Kolom yang dibaca kode lama dengan `JSON.parse` (`pref_email`, `file_ids`, dll.): `jsonb`. Kolom rujukan id (`surat_id`, `penerima_id`, `user_id`, `disposisi_id`): `text` boleh null, dengan `references`, tanpa default `''`. `balasan_dari_id`, `surat_balasan_id`, `created_by`, `*_by`: teks tanpa `references`.

**Templat fungsi API** (setiap aksi pengguna):

```sql
create or replace function public.surat_list(jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p jsonb := coalesce($1, '{}'::jsonb);
  saya bk.anggota := bk.saya();
begin
  -- perform bk.wajib_admin(saya);  -- bila minRole lama 'admin'
  ...
end $$;
revoke execute on function public.surat_list(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.surat_list(jsonb) to authenticated;
```

Aksi baca (`list`, `detail`, `me`) `stable`; lainnya bawaan (volatile). Semua nama objek ditulis lengkap dengan skemanya (`bk.surat`), karena `search_path` kosong. Fungsi khusus server memakai templat yang sama tanpa `bk.saya()`, dan `grant ... to service_role` saja.

**Galat.** `perform bk.galat(kode, pesan)` → `raise exception using message = pesan, hint = kode`. Kode dan pesan **sama dengan `createAppError` lama** di titik yang sama. Tampilan membaca `hint` sebagai kode.

**Keluaran.** Fungsi mengembalikan persis `data` yang dikembalikan handler lama (`route.handler(payload, ctx)` di `backend/Main.js:126`): nama kolom, tipe nilai, urutan baris, pesan `warning`. Serializer per entitas (`bk.json_pengguna`, `bk.json_surat`, `bk.json_absensi`, …) adalah port dari `toPublicUser`, `enrichSuratItem`, `serializeAbsensiRecord`, dst. Bantuan format: `bk.waktu(timestamptz) returns text` = `'YYYY-MM-DD"T"HH24:MI:SS"+07:00"'` di WIB, `''` bila null; `bk.tgl(date) returns text` = `'YYYY-MM-DD'`, `''` bila null. Hakim akhirnya uji pembanding (Task 5).

**Daftar fungsi** (34 untuk pengguna = 33 aksi lama + `berkas_izin`; 1 hook; 6 server). `backend/Main.js` punya 36 aksi: 33 menjadi fungsi database, 3 aksi unggah tetap ke Apps Script.

| Task | Fungsi untuk `authenticated` |
|---|---|
| 2 | `auth_login`, `auth_me` |
| 6 | `anggota_list`, `anggota_create`, `anggota_update`, `anggota_toggleactive`, `anggota_delete` |
| 7 | `surat_list`, `surat_detail`, `surat_create`, `surat_update`, `surat_delete`, `surat_toggleterlaksana`, `surat_deletefile` |
| 8 | `disposisi_create`, `disposisi_update`, `disposisi_delete`, `disposisi_updatestatus`, `tindaklanjut_create`, `tindaklanjut_delete`, `komentar_create`, `komentar_delete`, `tugas_list` |
| 9 | `harilibur_list`, `harilibur_save`, `harilibur_delete`, `saldocuti_list`, `saldocuti_save`, `pengaturan_updateabsensi` |
| 10 | `absensi_list`, `absensi_save`, `absensi_delete`, `absensi_deletebukti` |
| 11 | `berkas_izin` |

Hook (`supabase_auth_admin` saja): `hook_sebelum_user_dibuat`. Server (`service_role` saja): `berkas_catat`, `berkas_tugas`, `berkas_tandai_arsip`, `drive_akses` (Task 11), `cadangan_ambil`, `cadangan_pulihkan` (Task 14). Aksi yang tetap ke Apps Script: `surat.uploadFile`, `tindaklanjut.uploadFile`, `absensi.uploadBukti`, `drive.sinkronAkses`.

---

## Tahap 0: Fondasi

### Task 1: Fondasi tes SQL dan migrasi fondasi

**Files:**
- Create: `package.json`, `supabase/tests/stub-auth.sql`, `supabase/migrations/0001_fondasi.sql`, `tests/bantu/pg.js`, `tests/sql/fondasi.test.js`

**Interfaces:**
- Consumes: —
- Produces:
  - `bukaDb(): Promise<PGlite>`: database baru, menjalankan `stub-auth.sql` lalu semua `supabase/migrations/*.sql` urut nama, lalu `set timezone to 'Asia/Jakarta'`.
  - `panggil(db, fungsi, payload = {}, { email, sesi = 'sesi-uji', provider = 'google', peran = 'authenticated' } = {}): Promise<any>`. Dijalankan dalam satu transaksi: `set local role <peran>`, `set_config('request.jwt.claims', <klaim>, true)`, `select public.<fungsi>($1::jsonb)`. Klaim `{ sub: 'uid-' + email, email, role: peran, session_id: sesi, app_metadata: { provider } }`; peran `anon` tanpa klaim; `service_role` → `{ role: 'service_role' }`. Galat dilempar sebagai `GalatSql` dengan `.kode` (`hint`, atau `code` Postgres bila `hint` kosong) dan `.pesan`.
  - `isi(db, data)`: `select bk.impor($1::jsonb)` sebagai superuser; galat dilempar sebagai `GalatSql` juga. `aturWaktu(db, iso | null)`: `set_config('bk.sekarang_uji', iso ?? '', false)`.
  - SQL: skema `bk`; tabel `bk.anggota`, `bk.pengaturan`, `bk.log_aktivitas`, `bk.sesi_login(session_id text primary key, anggota_id text not null references bk.anggota(id) on delete cascade, dibuat timestamptz not null default bk.sekarang())`; `bk.sekarang()`, `bk.hari_ini()`, `bk.waktu(timestamptz)`, `bk.tgl(date)`, `bk.galat(text, text)`, `bk.catat_log(pelaku text, aksi text, entitas text, entitas_id text, detail text)`, `bk.pengaturan(kunci text, bawaan text) returns text`, `bk.impor(jsonb)`.

- [ ] **Step 1: Buat cabang dan simpan rancangan**

```bash
git switch -c pindah-supabase
git add .gitignore docs/RENCANA-PINDAH-SUPABASE.md docs/superpowers/plans/2026-12-07-pindah-supabase.md
git commit -m "Rancangan dan rencana kerja pindah ke Supabase"
```

- [ ] **Step 2: Buat `package.json` akar dan pasang PGlite**

```json
{ "private": true, "type": "module",
  "scripts": { "test": "node --test \"tests/**/*.test.js\"" },
  "devDependencies": { "@electric-sql/pglite": "0.6.2" } }
```

Run: `npm install` lalu `npm test`. Expected: semua tes lama PASS.

- [ ] **Step 3: Tulis tes yang gagal di `tests/sql/fondasi.test.js`**

```js
before(async () => { db = await bukaDb(); });

test('hari_ini dan waktu memakai WIB, bukan UTC', async () => {
  await aturWaktu(db, '2026-12-07T17:30:00Z'); // 00.30 WIB, 8 Desember
  const { rows } = await db.query("select bk.hari_ini()::text h, bk.waktu(bk.sekarang()) w, bk.tgl(null) k");
  assert.deepEqual(rows[0], { h: '2026-12-08', w: '2026-12-08T00:30:00+07:00', k: '' });
});

const BARIS_TEKS = { id: 'a1', created_at: '2026-12-07T09:00:00+07:00', created_by: 'system', updated_at: '',
  updated_by: '', deleted: 'false', nama: 'Admin Uji', email: 'admin@example.test', role: 'admin',
  aktif: 'TRUE', foto_url: '', pref_email: '{"surat":true}' };

test('impor menerima nilai teks gaya Spreadsheet', async () => {
  await isi(db, { tabel: { anggota: [BARIS_TEKS] } });
  const { rows } = await db.query("select aktif, pref_email->>'surat' s, updated_at, foto_url from bk.anggota");
  assert.deepEqual(rows[0], { aktif: true, s: 'true', updated_at: null, foto_url: '' });
});

test('impor menerima nilai bertipe dari cadangan', async () => {
  await isi(db, { tabel: { anggota: [{ ...BARIS_TEKS, aktif: true, updated_at: null, pref_email: { surat: true } }] } });
  assert.equal((await db.query("select count(*)::int n from bk.anggota where aktif")).rows[0].n, 1);
});

test('impor mengganti isi tabel yang disebut saja', async () => {
  await isi(db, { tabel: { anggota: [BARIS_TEKS] } });
  assert.equal((await db.query('select count(*)::int n from bk.pengaturan')).rows[0].n, 4);
  await assert.rejects(isi(db, { tabel: { tidak_ada: [] } }), (e) => e.kode === 'VALIDATION');
});

test('pengaturan bawaan sama dengan backend lama', async () => {
  const { rows } = await db.query(`select bk.pengaturan('sisa_cuti_maks','') a, bk.pengaturan('max_upload_mb','') b,
    bk.pengaturan('saldo_cuti_tahunan_default','') c, bk.pengaturan('cuti_bersama_potong_saldo','') d`);
  assert.deepEqual(rows[0], { a: '6', b: '20', c: '12', d: 'false' });
});

test('galat membawa kode di hint', async () => {
  await assert.rejects(db.query("select bk.galat('FORBIDDEN', 'Tidak boleh.')"),
    (e) => e.hint === 'FORBIDDEN' && e.message === 'Tidak boleh.');
});
```

- [ ] **Step 4: Jalankan, pastikan gagal**

Run: `node --test tests/sql/fondasi.test.js`. Expected: FAIL (`bk.hari_ini` belum ada).

- [ ] **Step 5: Tulis `stub-auth.sql`, `tests/bantu/pg.js`, dan `0001_fondasi.sql`**

- `stub-auth.sql`: peran `anon`, `authenticated`, `service_role`, `supabase_auth_admin` (nologin); skema `auth`; `auth.jwt() returns jsonb` = `coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb`.
- `0001_fondasi.sql`, urutannya:
  1. Zona waktu: `do $$ begin execute format('alter database %I set timezone to %L', current_database(), 'Asia/Jakarta'); end $$;` (berlaku di Supabase dan PGlite).
  2. `alter default privileges in schema public revoke execute on functions from public, anon, authenticated;`
  3. `create schema bk; revoke all on schema bk from public;`
  4. `bk.sekarang()` = `coalesce(nullif(current_setting('bk.sekarang_uji', true), '')::timestamptz, now())`; `bk.hari_ini()` = `(bk.sekarang() at time zone 'Asia/Jakarta')::date`.
  5. Tabel di atas, `alter table ... enable row level security` untuk semua tabel `bk` (tanpa policy: lapisan tambahan). Indeks unik `bk.anggota (lower(email)) where not deleted`, `bk.pengaturan (kunci) where not deleted`.
  6. Isi `bk.pengaturan` dengan 4 nilai bawaan dari `backend/Setup.js`.
  7. `bk.impor(data jsonb)`: urutan tetap `anggota, pengaturan, hari_libur, saldo_cuti, surat, surat_file, disposisi, tindak_lanjut, komentar, absensi, log_aktivitas, berkas`. Nama tabel di luar daftar → `VALIDATION`; tabel ada di daftar tetapi belum dibuat migrasinya → dilewati (seed lengkap bisa dipakai sejak Task 5, saat sebagian tabel belum ada). Hapus isi tabel yang disebut (urutan terbalik), lalu sisipkan (urutan maju) lewat `jsonb_populate_recordset`, setelah tiap nilai dinormalkan menurut tipe kolomnya (dibaca dari `pg_attribute`): teks `''` pada kolom bukan teks → `null`; teks pada kolom `jsonb` → di-parse; `'TRUE'/'FALSE'` (huruf apa pun) → boolean; `null` pada kolom teks `not null` → `''`; nilai bertipe diteruskan apa adanya.

- [ ] **Step 6: Jalankan tes**

Run: `npm test`. Expected: semua PASS (lama + `fondasi`).

- [ ] **Step 7: Commit**

```bash
git add package.json supabase tests/bantu/pg.js tests/sql/fondasi.test.js
git commit -m "Fondasi database Supabase dan tes SQL lokal dengan PGlite"
```

### Task 2: Login, sesi 7 hari, penjaga pendaftaran, dan hak panggil

**Files:**
- Create: `supabase/migrations/0002_login.sql`, `tests/sql/login.test.js`
- Modify: `tests/bantu/pg.js` (tambah `bukaSesi`)

**Interfaces:**
- Consumes: Task 1 (`bukaDb`, `panggil`, `isi`, `aturWaktu`, `bk.*`).
- Produces:
  - `bk.anggota_jwt() returns bk.anggota`: UNAUTHORIZED kecuali `auth.jwt()->'app_metadata'->>'provider' = 'google'` dan ada anggota `lower(email) = lower(auth.jwt()->>'email')`, aktif, tidak dihapus.
  - `bk.saya() returns bk.anggota`: `bk.anggota_jwt()` + ada baris `bk.sesi_login` untuk `auth.jwt()->>'session_id'` milik anggota itu dengan `dibuat >= bk.sekarang() - interval '7 days'`. Selain itu UNAUTHORIZED dengan pesan sesi berakhir yang dipakai `backend/Auth.js`.
  - `bk.wajib_admin(bk.anggota)`: FORBIDDEN dengan pesan `'Anda tidak memiliki hak akses untuk tindakan ini.'` (sama dengan `backend/Main.js`).
  - `bk.json_pengguna(bk.anggota) returns jsonb`: port `toPublicUser` (`backend/Auth.js:168`).
  - `public.auth_login(jsonb)` → `{ user }`. `bk.anggota_jwt()`, lalu `insert into bk.sesi_login ... on conflict do nothing`, lalu bila baris sesi itu sudah lewat 7 hari → UNAUTHORIZED (login ulang tidak memperpanjang). Hapus baris `sesi_login` yang `dibuat` lebih dari 8 hari. Catat log login sama seperti `handleLogin` lama.
  - `public.auth_me(jsonb)`: keluaran sama dengan `handleAuthMe` lama.
  - `public.hook_sebelum_user_dibuat(event jsonb) returns jsonb`: `'{}'` bila `event->'user'->>'email'` milik anggota aktif tidak terhapus (tanpa beda huruf besar/kecil); selain itu `{"error":{"http_code":403,"message":"Email ini belum terdaftar sebagai anggota Bangkom. Hubungi admin."}}`. `security definer`, execute hanya untuk `supabase_auth_admin`.
  - `bukaSesi(db, email, sesi = 'sesi-uji', dibuat = null)` di `pg.js`: menyisipkan `bk.sesi_login` langsung sebagai superuser (untuk uji pembanding, tanpa menulis log login).

- [ ] **Step 1: Tulis tes yang gagal di `tests/sql/login.test.js`**

```js
const ADMIN = { id: 'a-admin', nama: 'Admin Uji', email: 'admin@example.test', role: 'admin', aktif: true };
const BUDI = { id: 'a-budi', nama: 'Budi Uji', email: 'budi@example.test', role: 'anggota', aktif: true };
beforeEach(async () => { await aturWaktu(db, null); await isi(db, { tabel: { anggota: [ADMIN, BUDI] } }); });
const tolak = (e) => e.kode === 'UNAUTHORIZED';

test('anggota aktif bisa login lalu auth.me', async () => {
  const masuk = await panggil(db, 'auth_login', {}, { email: 'BUDI@example.test', sesi: 's-budi' });
  assert.equal(masuk.user.id, 'a-budi');
  assert.equal((await panggil(db, 'auth_me', {}, { email: 'budi@example.test', sesi: 's-budi' })).user.email, 'budi@example.test');
});

test('belum memanggil auth_login ditolak', async () => {
  await assert.rejects(panggil(db, 'auth_me', {}, { email: 'budi@example.test', sesi: 'tanpa-login' }), tolak);
});

test('email asing, nonaktif, atau terhapus ditolak', async () => {
  await assert.rejects(panggil(db, 'auth_login', {}, { email: 'asing@example.test' }), tolak);
  await db.query("update bk.anggota set aktif = false where id = 'a-budi'");
  await assert.rejects(panggil(db, 'auth_login', {}, { email: 'budi@example.test' }), tolak);
  await db.query("update bk.anggota set aktif = true, deleted = true where id = 'a-budi'");
  await assert.rejects(panggil(db, 'auth_login', {}, { email: 'budi@example.test' }), tolak);
});

test('login selain Google ditolak', async () => {
  await assert.rejects(panggil(db, 'auth_login', {}, { email: 'budi@example.test', provider: 'email' }), tolak);
});

test('sesi lewat 7 hari ditolak dan login ulang tidak memperpanjang', async () => {
  await aturWaktu(db, '2026-12-01T00:00:00Z');
  await panggil(db, 'auth_login', {}, { email: 'budi@example.test', sesi: 's1' });
  await aturWaktu(db, '2026-12-07T23:59:00Z');
  await panggil(db, 'auth_me', {}, { email: 'budi@example.test', sesi: 's1' });
  await aturWaktu(db, '2026-12-08T00:00:01Z');
  await assert.rejects(panggil(db, 'auth_me', {}, { email: 'budi@example.test', sesi: 's1' }), tolak);
  await assert.rejects(panggil(db, 'auth_login', {}, { email: 'budi@example.test', sesi: 's1' }), tolak);
});

test('email diganti admin memutus akses saat itu juga', async () => {
  await panggil(db, 'auth_login', {}, { email: 'budi@example.test', sesi: 's2' });
  await db.query("update bk.anggota set email = 'budi.baru@example.test' where id = 'a-budi'");
  await assert.rejects(panggil(db, 'auth_me', {}, { email: 'budi@example.test', sesi: 's2' }), tolak);
});

test('hook pendaftaran menolak email asing dan menerima anggota aktif', async () => {
  const hook = async (email) => (await db.query('select public.hook_sebelum_user_dibuat($1::jsonb) h',
    [JSON.stringify({ user: { email } })])).rows[0].h;
  assert.equal((await hook('asing@example.test')).error.http_code, 403);
  assert.deepEqual(await hook('Admin@Example.test'), {});
});

test('hak panggil semua fungsi public dan skema bk tertutup', async () => {
  const SERVER = ['berkas_catat', 'berkas_tugas', 'berkas_tandai_arsip', 'drive_akses', 'cadangan_ambil', 'cadangan_pulihkan'];
  const { rows } = await db.query(`select p.oid::regprocedure::text sig, p.proname nama, p.prosecdef def,
      coalesce(array_to_string(p.proconfig, ','), '') conf
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`);
  const boleh = async (peran, sig) =>
    (await db.query('select has_function_privilege($1, $2, \'execute\') b', [peran, sig])).rows[0].b;
  for (const f of rows) {
    assert.equal(await boleh('anon', f.sig), false, f.sig);
    assert.ok(f.def && f.conf.includes('search_path=""'), `${f.sig} harus security definer + search_path kosong`);
    if (f.nama === 'hook_sebelum_user_dibuat') {
      assert.equal(await boleh('authenticated', f.sig), false);
      assert.equal(await boleh('supabase_auth_admin', f.sig), true);
    } else if (SERVER.includes(f.nama)) {
      assert.equal(await boleh('authenticated', f.sig), false, f.sig);
      assert.equal(await boleh('service_role', f.sig), true, f.sig);
    } else {
      assert.equal(await boleh('authenticated', f.sig), true, f.sig);
    }
  }
  for (const peran of ['anon', 'authenticated']) {
    assert.equal((await db.query("select has_schema_privilege($1, 'bk', 'usage') b", [peran])).rows[0].b, false);
  }
});
```

Tes hak panggil ini berjalan ulang setiap task berikutnya menambah fungsi: fungsi baru yang lupa dikunci langsung gagal.

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `node --test tests/sql/login.test.js`. Expected: FAIL (`auth_login` belum ada).

- [ ] **Step 3: Tulis `0002_login.sql` dan `bukaSesi`**

Sesuai Interfaces. Hook memakai templat fungsi dengan `grant execute ... to supabase_auth_admin` saja.

- [ ] **Step 4: Jalankan tes**

Run: `npm test`. Expected: semua PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0002_login.sql tests/sql/login.test.js tests/bantu/pg.js
git commit -m "Login Google, sesi 7 hari, dan penjaga pendaftaran di database"
```

### Task 3: Tampilan bicara ke Supabase

**Files:**
- Modify: `frontend/package.json`, `frontend/src/config.js`, `frontend/src/api/client.js`, `frontend/src/auth/AuthContext.jsx`, `frontend/src/auth/LoginPage.jsx`, `tests/percepatan.test.js` (hapus tes 'Ingatan data frontend…' saja; isinya pindah)
- Create: `frontend/src/api/supabase.js`, `tests/klien.test.js`

**Interfaces:**
- Consumes: nama fungsi dari Kontrak bersama; `auth_login` → `{ user }`.
- Produces:
  - `config.js`: `SUPABASE_URL = 'https://bmgnrpvehrxnsjyspgzz.supabase.co'`, `SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_HYnpFRTA_rnXO5gQjG03CQ_c9B961GO'` (proyek uji; diganti di Task 16), `BERKAS_URL` (pengganti `API_URL`, sementara masih URL Apps Script lama; diganti di Task 13), `GOOGLE_CLIENT_ID` tetap.
  - `supabase.js`: `export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'bangkom_sesi' } })`.
  - `client.js`: `namaRpc(action): string`; `galatSupabase(error, status): ApiError`; `kirimKeBerkas(action, payload, token): Promise<any>`; `apiRequest(action, payload)` (opsi `skipSession` dihapus); `getStoredSession(): string` = id pengguna sesi Supabase aktif atau `''`; `dataTerakhir`, `ApiError` tetap. `setStoredSession` dihapus.
  - `AuthContext`: `loginWithGoogle(credential: string, nonce: string)`.

Aturan `client.js`:
- `AKSI_BERKAS = new Set(['surat.uploadFile', 'tindaklanjut.uploadFile', 'absensi.uploadBukti', 'drive.sinkronAkses'])` → `kirimKeBerkas` dengan token `(await supabase.auth.getSession()).data.session?.access_token`; amplop permintaan/jawaban sama dengan Apps Script sekarang (`{action, session, payload}` / `{ok, data|error}`).
- Aksi lain → `supabase.rpc(namaRpc(action), payload)`; `data` diteruskan, `error` diterjemahkan `galatSupabase`.
- `galatSupabase`: `hint` ∈ {UNAUTHORIZED, FORBIDDEN, VALIDATION, NOT_FOUND, CONFLICT} → kode itu dan `message` apa adanya; `code === '42501'`, `PGRST301`, `PGRST303` atau `status === 401` → UNAUTHORIZED `'Sesi login berakhir. Silakan masuk lagi.'`; tanpa `code` (gagal jaringan) → SERVER `'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'`; lainnya → SERVER `'Terjadi kesalahan pada server.'` (pesan mentah Postgres tidak pernah ditampilkan).
- UNAUTHORIZED: `await supabase.auth.signOut({ scope: 'local' })`, lalu kirim event `bangkom:sesi-berakhir` seperti sekarang.
- Ingatan (`AKSI_BACA`, `generasi`, `lupakanSemua`) tidak berubah. `supabase.auth.onAuthStateChange` memperbarui id pengguna dan memanggil `lupakanSemua()` saat pengguna berganti.

Aturan login:
- `LoginPage`: buat `mentah = crypto.randomUUID()` dan `hash` = SHA-256 heksadesimal dari `mentah` (`crypto.subtle.digest`) sebelum `google.accounts.id.initialize({ ..., nonce: hash })`; callback → `loginWithGoogle(response.credential, mentah)`. Tampilan halaman tidak berubah.
- `loginWithGoogle`: `supabase.auth.signInWithIdToken({ provider: 'google', token: credential, nonce })`; galat → `ApiError('UNAUTHORIZED', error.message)` (pesan hook tampil apa adanya). Lalu `apiRequest('auth.login')` → `setUser(data.user)`; bila gagal: `signOut({ scope: 'local' })` lalu lempar ulang.
- `checkSession`: tanpa sesi dari `supabase.auth.getSession()` → `user = null`; ada sesi → `auth.me`.
- `logout`: `supabase.auth.signOut({ scope: 'local' })` (hanya perangkat ini, seperti sekarang), `setUser(null)`, `disableAutoSelect()`.

- [ ] **Step 1: Pasang pustaka**

Run: `cd frontend && npm install @supabase/supabase-js@2 --save-exact`. Expected: `frontend/package.json` berisi versi tepat tanpa `^`.

- [ ] **Step 2: Tulis tes yang gagal di `tests/klien.test.js`**

Atur `globalThis.localStorage` (Map sederhana), `globalThis.window = new EventTarget()`, dan `globalThis.fetch` tiruan **sebelum** `await import('../frontend/src/api/client.js')`. Fetch tiruan mencatat permintaan terakhir di `terakhir = { url, body }` dan menjawab `new Response(JSON.stringify(isi), { status, headers: { 'content-type': 'application/json' } })`, dengan `jawab(status, isi)` untuk mengatur jawaban berikutnya (bawaan: 200, `[{ id: 's1' }]`).

```js
test('nama aksi menjadi nama fungsi database', () => {
  assert.equal(namaRpc('surat.list'), 'surat_list');
  assert.equal(namaRpc('anggota.toggleActive'), 'anggota_toggleactive');
  assert.equal(namaRpc('pengaturan.updateAbsensi'), 'pengaturan_updateabsensi');
});

test('galat database diterjemahkan tanpa membocorkan pesan mentah', () => {
  const a = galatSupabase({ code: 'P0001', hint: 'FORBIDDEN', message: 'Hanya admin.' }, 400);
  assert.deepEqual([a.code, a.message], ['FORBIDDEN', 'Hanya admin.']);
  assert.equal(galatSupabase({ code: '42501', message: 'permission denied for function x' }, 401).code, 'UNAUTHORIZED');
  const c = galatSupabase({ code: '23505', message: 'duplicate key value' }, 409);
  assert.deepEqual([c.code, c.message], ['SERVER', 'Terjadi kesalahan pada server.']);
  assert.equal(galatSupabase({ code: '', message: 'TypeError: fetch failed' }, 0).message,
    'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.');
});

test('aksi baca lewat RPC dan diingat; perubahan membuang ingatan', async () => {
  const data = await apiRequest('surat.list', {});
  assert.ok(terakhir.url.endsWith('/rest/v1/rpc/surat_list'));
  assert.equal(terakhir.body, '{}');
  assert.deepEqual(dataTerakhir('surat.list', {}), data);
  await apiRequest('komentar.create', { surat_id: 's1', isi: 'x' });
  assert.equal(dataTerakhir('surat.list', {}), undefined);
});

test('aksi file dikirim ke Apps Script membawa token', async () => {
  jawab(200, { ok: true, data: { id: 'f1' } });
  assert.deepEqual(await kirimKeBerkas('surat.uploadFile', { surat_id: 's1' }, 'token-uji'), { id: 'f1' });
  assert.equal(terakhir.url, BERKAS_URL);
  assert.deepEqual(JSON.parse(terakhir.body), { action: 'surat.uploadFile', session: 'token-uji', payload: { surat_id: 's1' } });
  jawab(200, { ok: false, error: { code: 'FORBIDDEN', message: 'Tidak boleh.' } });
  await assert.rejects(kirimKeBerkas('surat.uploadFile', {}, 'token-uji'), (e) => e.code === 'FORBIDDEN');
});

test('UNAUTHORIZED memicu bangkom:sesi-berakhir', async () => {
  const pesan = 'Sesi login berakhir. Silakan masuk lagi.';
  jawab(400, { code: 'P0001', details: null, hint: 'UNAUTHORIZED', message: pesan });
  let detail = null;
  window.addEventListener('bangkom:sesi-berakhir', (e) => { detail = e.detail; }, { once: true });
  await assert.rejects(apiRequest('auth.me'), (e) => e.code === 'UNAUTHORIZED');
  assert.equal(detail, pesan);
});
```

- [ ] **Step 3: Jalankan, pastikan gagal**

Run: `node --test tests/klien.test.js`. Expected: FAIL (`namaRpc` belum diekspor).

- [ ] **Step 4: Terapkan perubahan `config.js`, `supabase.js`, `client.js`, `AuthContext.jsx`, `LoginPage.jsx`**

Sesuai Interfaces dan aturan di atas. Pindahkan inti tes 'Ingatan data frontend' dari `tests/percepatan.test.js:39` ke tes ketiga di atas, lalu hapus tes lama itu.

- [ ] **Step 5: Jalankan tes dan build**

Run: `npm test`, lalu `cd frontend && npm run build`. Expected: semua PASS, build sukses tanpa peringatan baru.

- [ ] **Step 6: Cek halaman login**

Jalankan `npm run dev` di `frontend`, buka `http://localhost:5173` dengan `playwright-cli`: tombol Google tampil, tidak ada galat di console, tampilan sama dengan sebelumnya.

- [ ] **Step 7: Commit**

```bash
git add frontend/package.json frontend/src tests/klien.test.js tests/percepatan.test.js
git commit -m "Tampilan memakai Supabase untuk login dan permintaan data"
```

### Task 4: Proyek uji siap dan ukur dengan login (akhir Tahap 0)

**Files:**
- Modify: `SETUP.md` (bagian baru "Pindah ke Supabase", sub-bagian A: pengaturan dashboard)

**Interfaces:**
- Consumes: migrasi 0001–0002, tampilan Task 3.
- Produces: proyek `bangkom-uji-coba` dengan migrasi 0001–0002, login Google aktif, dua akun uji terdaftar.

- [ ] **Step 1: Bersihkan sisa uji kecepatan (MCP `execute_sql`, proyek `bmgnrpvehrxnsjyspgzz`)**

```sql
drop table if exists public.uji_komentar, public.uji_absensi, public.uji_surat cascade;
drop function if exists public.uji_daftar_surat(), public.uji_galat();
```

Minta user menghapus Edge Function `uji-kecepatan` di dashboard. Cek dengan MCP `list_edge_functions`: kosong.

- [ ] **Step 2: Terapkan migrasi**

MCP `apply_migration` untuk `0001_fondasi` dan `0002_login` (isi = isi file). Lalu `execute_sql`: `select bk.waktu(now()), current_setting('timezone')` → berakhiran `+07:00`; `select has_function_privilege('anon', 'public.auth_me(jsonb)', 'execute')` → `false`. MCP `get_advisors` (security): tidak ada level ERROR.

- [ ] **Step 3: Pastikan PostgREST meneruskan body ke parameter jsonb tanpa nama**

Run: `curl -s -X POST https://bmgnrpvehrxnsjyspgzz.supabase.co/rest/v1/rpc/auth_me -H "apikey: <publishable>" -H "Content-Type: application/json" -d "{}"`. Expected: galat izin (`42501`), **bukan** `PGRST202` (fungsi tidak ditemukan).

- [ ] **Step 4: Tulis SETUP.md bagian A, lalu minta user mengerjakannya**

Langkah untuk user (proyek uji sekarang, proyek asli nanti di Task 16):
1. Google Cloud Console → APIs & Services → Credentials → OAuth client web yang sudah ada → salin atau buat *client secret*.
2. Supabase → Authentication → Sign In / Providers → Google: aktifkan; Client IDs = Client ID di `frontend/src/config.js`; Client Secret = dari langkah 1; *Skip nonce check* tetap mati.
3. Provider Email: matikan. "Allow new users to sign up" tetap hidup.
4. Authentication → Hooks → Before User Created → Postgres → `public.hook_sebelum_user_dibuat`.
5. Akun Supabase: aktifkan verifikasi dua langkah.

- [ ] **Step 5: Daftarkan akun uji (MCP `execute_sql`)**

`select bk.impor(...)` berisi dua anggota: admin = email Gmail pribadi user (nama "Stefanus Geraldi", role admin), dan `bangkom.ppsdmpu@gmail.com` (nama "Akun Bangkom", role anggota) untuk mencoba tampilan anggota biasa.

- [ ] **Step 6: Coba login di laptop**

`npm run dev` di `frontend`, buka `http://localhost:5173` di Chrome user, masuk sebagai admin (klik tombol Google; jangan mengetik password). Expected: masuk berhasil. Halaman yang memanggil aksi yang belum dipindah boleh menampilkan galat untuk sementara. Lalu uji penolakan: set akun bangkom `aktif = false`, login sebagai bangkom → ditolak; hapus barisnya, login → ditolak oleh hook dengan pesan hook; kembalikan barisnya.

- [ ] **Step 7: Ukur**

Muat ulang halaman 10 kali; baca `performance.getEntriesByType('resource').filter((e) => e.name.includes('/rpc/auth_me'))` lewat `javascript_tool`. Expected: median durasi < 500 ms. Bila lebih: **berhenti** dan laporkan ke user sebelum lanjut.

- [ ] **Step 8: Commit dan berhenti**

```bash
git add SETUP.md
git commit -m "Panduan pengaturan dashboard Supabase"
```

Laporkan ke user: hasil ukur, apa yang sudah bisa dicoba, Tahap 1 berikutnya. Tunggu persetujuan.

---

## Tahap 1: Anggota dan persuratan

### Task 5: Uji pembanding backend lama vs baru

**Files:**
- Create: `berkas/PetaSheet.js`, `tests/bantu/backendLama.js`, `tests/bantu/seed.js`, `tests/paritas.test.js`

**Interfaces:**
- Consumes: Task 1–2 (`bukaDb`, `isi`, `bukaSesi`, `panggil`, `aturWaktu`).
- Produces:
  - `berkas/PetaSheet.js`: `var PETA_SHEET = { Users: 'anggota', Surat: 'surat', SuratFile: 'surat_file', Disposisi: 'disposisi', TindakLanjut: 'tindak_lanjut', Komentar: 'komentar', Absensi: 'absensi', SaldoCuti: 'saldo_cuti', HariLibur: 'hari_libur', LogAktivitas: 'log_aktivitas', Pengaturan: 'pengaturan' };` (file Apps Script; tes memuatnya lewat `vm`).
  - `muatBackendLama(seedLama, { hariIni, sekarang }) → { jalankan(action, payload, pelakuId), routes }` (`routes` = objek `ROUTES` dari sandbox): salinan pola `createMemoryBackend` di `tests/fase2.test.js:10` (semua file `backend/*.js`, efek Drive ditiru tanpa aksi), `todayWibYmd`/`nowWibIso` dikunci, `ctx` dibangun seperti `authenticateSession` di `backend/Auth.js` untuk pelaku itu, lalu `ROUTES[action].handler(payload, ctx)` setelah cek `minRole` seperti `backend/Main.js:115-123`. Mengembalikan `{ ok: true, data }` atau `{ ok: false, code, message }`.
  - `SEED_LAMA` (bentuk teks persis seperti sel Spreadsheet, kunci = nama sheet), `PELAKU = { ADMIN, ADMIN2, BUDI, CITRA, DEWI, EKO }`, `HARI_INI = '2026-12-08'`, `SEKARANG = '2026-12-08T10:00:00+07:00'`, `keSeedBaru(SEED_LAMA) → { tabel }` (ganti nama sheet lewat `PETA_SHEET`, nilai tetap teks: `bk.impor` yang menormalkan).
  - `KASUS_BACA` dan `KASUS_TOLAK`: larik `[action, payload, pelaku]` yang ditambah tiap task.

Isi seed (nama palsu, email `@example.test`): ADMIN (admin aktif), ADMIN2 (admin nonaktif), BUDI dan CITRA (anggota aktif), DEWI (nonaktif), EKO (terhapus). Setiap jenis dokumen (Surat Masuk, Surat Keluar, SK, Nota Dinas, Surat Tugas); dokumen tanpa deadline; deadline lewat; terlaksana manual; dengan disposisi berstatus Didisposisi, Dalam Proses, Selesai; disposisi lewat deadline; surat keluar membalas surat masuk yang terhapus; satu dokumen terhapus; lampiran (satu terhapus); tindak lanjut dengan `file_ids`; komentar (satu terhapus); absensi BUDI dan CITRA berisi keterangan dan bukti, cuti tahunan, sakit, rentang beberapa hari dengan satu bukti; hari libur Desember 2026; saldo cuti 2026 dan 2027; log login ADMIN dan BUDI; pengaturan bawaan. **Setiap kolom opsional kosong di minimal satu baris.**

- [ ] **Step 1: Tulis `tests/paritas.test.js`**

```js
before(async () => { db = await bukaDb(); });

for (const [action, payload, pelaku] of KASUS_BACA) {
  test(`sama: ${action} ${JSON.stringify(payload)} oleh ${pelaku.nama}`, async () => {
    await aturWaktu(db, SEKARANG);
    await isi(db, keSeedBaru(SEED_LAMA));
    await bukaSesi(db, pelaku.email);
    const lama = muatBackendLama(SEED_LAMA, { hariIni: HARI_INI, sekarang: SEKARANG }).jalankan(action, payload, pelaku.id);
    assert.equal(lama.ok, true, lama.message);
    assert.deepEqual(await panggil(db, namaRpc(action), payload, { email: pelaku.email }), lama.data);
  });
}

for (const [action, payload, pelaku] of KASUS_TOLAK) {
  test(`sama-sama menolak: ${action} oleh ${pelaku.nama}`, async () => {
    // seperti di atas; lama.ok harus false, lalu:
    await assert.rejects(panggil(db, namaRpc(action), payload, { email: pelaku.email }),
      (e) => e.kode === lama.code && e.pesan === lama.message);
  });
}

test('setiap aksi lama punya fungsi database', { todo: 'lengkap setelah Task 11' }, async () => {
  const ROUTES = muatBackendLama(SEED_LAMA, {}).routes; // ekspos ROUTES dari sandbox
  const KE_APPS_SCRIPT = ['surat.uploadFile', 'tindaklanjut.uploadFile', 'absensi.uploadBukti'];
  for (const action of Object.keys(ROUTES).filter((a) => !KE_APPS_SCRIPT.includes(a))) {
    const { rows } = await db.query("select count(*)::int n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = $1", [namaRpc(action)]);
    assert.equal(rows[0].n, 1, action);
  }
});
```

`namaRpc` diimpor dari `frontend/src/api/client.js` atau disalin satu baris. Kasus awal: `['auth.me', {}, PELAKU.ADMIN]`, `['auth.me', {}, PELAKU.BUDI]`.

- [ ] **Step 2: Jalankan**

Run: `node --test tests/paritas.test.js`. Expected: kasus `auth.me` PASS. Bila beda, perbaiki `bk.json_pengguna` (Task 2), bukan tesnya.

- [ ] **Step 3: Commit**

```bash
git add berkas/PetaSheet.js tests/bantu tests/paritas.test.js
git commit -m "Uji pembanding backend lama dan baru"
```

### Task 6: Anggota

**Files:**
- Create: `supabase/migrations/0003_anggota.sql`, `tests/sql/anggota.test.js`
- Modify: `tests/bantu/seed.js` (kasus)

**Interfaces:**
- Consumes: Kontrak bersama, Task 2, Task 5.
- Produces: `anggota_list`, `anggota_create`, `anggota_update`, `anggota_toggleactive`, `anggota_delete` (port handler di `backend/Anggota.js`; `minRole` dari `backend/Main.js`). Tanpa efek Drive: akses folder diatur `drive.sinkronAkses` (Task 12–13). Jawaban tidak lagi berisi `warning` akses Drive.

Aturan tambahan:
- Sebelum menghitung admin aktif (aturan admin aktif terakhir), kunci barisnya: `perform 1 from bk.anggota where role = 'admin' and aktif and not deleted for update;` supaya dua admin yang saling menurunkan bersamaan tidak menghabiskan admin.
- Email disimpan huruf kecil; duplikat ditolak dengan kode dan pesan yang sama dengan backend lama.

- [ ] **Step 1: Tulis tes yang gagal**

Port ke `panggil()` dengan skenario dan nilai harapan yang sama: `tests/review.test.js:31` (admin aktif terakhir tidak bisa diturunkan), `:38` (admin nonaktif boleh diturunkan), `:43` (dinonaktifkan atau dihapus → `auth_me` UNAUTHORIZED), `:67` (waktu login terakhir hanya untuk admin, dari log login terbaru), `tests/fase0.test.js:140` (email dinormalkan, tidak valid ditolak). Tambahan: `anggota biasa ditolak FORBIDDEN untuk keempat aksi admin`.

Kasus pembanding: `KASUS_BACA` += `anggota.list` oleh ADMIN dan BUDI. `KASUS_TOLAK` += `anggota.create` oleh BUDI; `anggota.update` yang menurunkan ADMIN (admin aktif satu-satunya) oleh ADMIN.

- [ ] **Step 2: Jalankan, pastikan gagal.** Run: `node --test tests/sql/anggota.test.js tests/paritas.test.js`. Expected: FAIL (fungsi belum ada).
- [ ] **Step 3: Tulis `0003_anggota.sql`.**
- [ ] **Step 4: Jalankan.** Run: `npm test`. Expected: semua PASS.
- [ ] **Step 5: Commit.** `git commit -m "Kelola anggota di database"` (file di atas).

### Task 7: Surat

**Files:**
- Create: `supabase/migrations/0004_surat.sql`, `tests/sql/surat.test.js`
- Modify: `tests/bantu/seed.js` (kasus)

**Interfaces:**
- Consumes: Kontrak bersama, Task 6.
- Produces:
  - Tabel `bk.surat`, `bk.surat_file`, `bk.disposisi`, `bk.tindak_lanjut`, `bk.komentar` (semuanya di sini, karena status dan detail surat bergantung pada disposisi). Indeks pada setiap kolom rujukan.
  - `bk.status_surat(...)` (port `computeSuratStatus`), `bk.json_surat(...)` (port `enrichSuratItem`), `bk.riwayat_surat(surat_id text) returns jsonb` (port `buildSuratRiwayat` + `formatLogRingkasan`).
  - `surat_list`, `surat_detail`, `surat_create`, `surat_update`, `surat_delete`, `surat_toggleterlaksana`, `surat_deletefile` (port `backend/Surat.js`). Hapus hanya *soft delete*; pemindahan file ke Arsip dikerjakan Apps Script (Task 11–12).
  - `sanitizeCellValue` tidak dipindah: database tidak menjalankan rumus.

- [ ] **Step 1: Tulis tes yang gagal**

Port dengan nilai harapan yang sama: `tests/fase1.test.js:158`, `:178`, `:229`, `:242`, `:355` (bagian hak hapus saja; bagian arsip pindah ke Task 11), `:434`. Tambahan (Review Focus 3):

```js
test('terlambat dihitung dengan tanggal WIB', async () => {
  await aturWaktu(db, '2026-12-07T17:30:00Z'); // sudah 8 Desember di WIB
  // seed: satu Nota Dinas deadline '2026-12-07', belum terlaksana, tanpa disposisi
  const item = (await panggil(db, 'surat_list', {}, { email: ADMIN.email })).find((x) => x.id === 'nd-1');
  assert.equal(item.terlambat, true); // nama kolom mengikuti enrichSuratItem
});
```

Kasus pembanding: `surat.list` `{}` oleh ADMIN dan BUDI; `surat.detail` `{ id }` untuk setiap dokumen seed (terhapus pun) oleh ADMIN dan BUDI. Tolak: `surat.delete` oleh bukan pencatat/bukan admin; `surat.toggleTerlaksana` pada dokumen yang sudah didisposisi; `surat.deleteFile` oleh bukan pencatat/pengunggah/admin.

- [ ] **Step 2: Jalankan, pastikan gagal.** Run: `node --test tests/sql/surat.test.js tests/paritas.test.js`.
- [ ] **Step 3: Tulis `0004_surat.sql`.**
- [ ] **Step 4: Jalankan.** Run: `npm test`. Expected: semua PASS.
- [ ] **Step 5: Commit.** `git commit -m "Persuratan di database"`.

### Task 8: Disposisi, tindak lanjut, komentar, Tugas Saya (akhir Tahap 1)

**Files:**
- Create: `supabase/migrations/0005_disposisi.sql`, `tests/sql/disposisi.test.js`
- Modify: `tests/bantu/seed.js` (kasus)

**Interfaces:**
- Consumes: Task 7 (tabel).
- Produces: `disposisi_create`, `disposisi_update`, `disposisi_delete`, `disposisi_updatestatus`, `tindaklanjut_create` (`file_ids = '[]'`; file datang lewat `tindaklanjut.uploadFile` di Apps Script), `tindaklanjut_delete`, `komentar_create`, `komentar_delete`, `tugas_list` (port `backend/Disposisi.js`, termasuk `classifyTugasGroup`).

- [ ] **Step 1: Tulis tes yang gagal**

Port: `tests/fase1.test.js:279`, `:328`, `:415`; `tests/fase2.test.js:451` (bagian hak hapus; bagian arsip pindah ke Task 11). Kasus pembanding: `tugas.list` oleh ADMIN, BUDI, CITRA. Tolak: `disposisi.updateStatus` ke Selesai oleh bukan penerima; `disposisi.update` oleh bukan pembuat/bukan admin; disposisi yang sudah Selesai diubah; `komentar.delete` dan `tindaklanjut.delete` oleh orang lain.

- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Tulis `0005_disposisi.sql`.**
- [ ] **Step 4: Jalankan.** Run: `npm test`. Expected: semua PASS.
- [ ] **Step 5: Commit.** `git commit -m "Disposisi, tindak lanjut, komentar, dan Tugas Saya di database"`.
- [ ] **Step 6: Terapkan ke proyek uji dan coba di laptop**

MCP `apply_migration` 0003–0005; `get_advisors` tanpa ERROR. Di `localhost:5173`: sebagai admin buat anggota palsu, buat surat (tanpa lampiran), disposisi ke akun bangkom, komentar, tandai terlaksana; sebagai akun bangkom cek Tugas Saya dan ubah status. Bersihkan data `[UJI]` sesudahnya. **Berhenti**: laporkan ke user, tunggu persetujuan Tahap 2.

---

## Tahap 2: Absensi

### Task 9: Hari libur, saldo cuti, pengaturan absensi

**Files:**
- Create: `supabase/migrations/0006_libur_saldo.sql`, `tests/sql/libur-saldo.test.js`
- Modify: `tests/bantu/seed.js` (kasus)

**Interfaces:**
- Consumes: Kontrak bersama.
- Produces:
  - Tabel `bk.hari_libur`, `bk.saldo_cuti` (unik `(user_id, tahun) where not deleted`), `bk.absensi` (unik `(user_id, tanggal) where not deleted`; tabel dibuat di sini karena saldo bergantung pada pemakaian cuti).
  - `bk.isi_libur_awal()`: menyisipkan 28 hari libur `DEFAULT_HARI_LIBUR` dari `backend/Setup.js` hanya bila `bk.hari_libur` kosong; dipanggil di akhir migrasi.
  - `bk.hari_kerja(date) returns boolean` (`isHariKerja`), `bk.pemakaian_cuti(user_id text, tahun int)` (`countPemakaianCutiTahunan`), `bk.saldo_cuti_user(user_id text, tahun int) returns jsonb` (`computeSaldoCutiUser`).
  - `harilibur_list`, `harilibur_save`, `harilibur_delete`, `saldocuti_list`, `saldocuti_save`, `pengaturan_updateabsensi` (port `backend/Absensi.js`).

- [ ] **Step 1: Tulis tes yang gagal**

Port: `tests/fase2.test.js:176`, `:238`, `:529`, `:437` (versi baru: setelah `bukaDb()` ada 28 baris; `select bk.isi_libur_awal()` lagi tetap 28; setelah semua dihapus lalu dipanggil → 28). Kasus pembanding: `harilibur.list {}` oleh BUDI; `saldocuti.list { tahun: 2026 }` dan `{ tahun: 2027 }` oleh ADMIN. Tolak: `harilibur.save`, `saldocuti.save`, `pengaturan.updateAbsensi` oleh BUDI.

- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Tulis `0006_libur_saldo.sql`.**
- [ ] **Step 4: Jalankan.** Run: `npm test`. Expected: semua PASS.
- [ ] **Step 5: Commit.** `git commit -m "Hari libur, saldo cuti, dan pengaturan absensi di database"`.

### Task 10: Absensi (akhir Tahap 2)

**Files:**
- Create: `supabase/migrations/0007_absensi.sql`, `tests/sql/absensi.test.js`
- Modify: `tests/bantu/seed.js` (kasus)

**Interfaces:**
- Consumes: Task 9.
- Produces: `bk.rentang_tanggal(...)` (`expandAbsensiDates`), `bk.boleh_ubah_absensi(...)` (`canEditAbsensi`), `bk.json_absensi(row, saya)` (`serializeAbsensiRecord`, termasuk privasi keterangan/bukti); `absensi_list` (payload `{ bulan }`), `absensi_save` (jawaban memuat `ids` seperti sekarang; simpan pakai `insert ... on conflict (user_id, tanggal) where not deleted do update`), `absensi_delete`, `absensi_deletebukti` (mengosongkan kolom bukti; filenya diarsip Task 11–12 bila tak dipakai lagi).

- [ ] **Step 1: Tulis tes yang gagal**

Port: `tests/fase2.test.js:188`, `:213`, `:286`, `:313`, `:352`. Tambahan (Review Focus 3): pada `2026-12-07T17:30:00Z`, BUDI mengubah absensinya tanggal `2026-12-07` → tercatat di log sebagai tanggal lewat, sama seperti skenario `:313`. Tambahan: `simpan dua kali untuk tanggal yang sama tetap satu baris`.

Kasus pembanding: `absensi.list { bulan: '2026-12' }` dan `{ bulan: '2027-01' }` oleh ADMIN, BUDI, CITRA. Tolak: `absensi.save` untuk CITRA oleh BUDI; `absensi.delete` dan `absensi.deleteBukti` milik CITRA oleh BUDI.

- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Tulis `0007_absensi.sql`.**
- [ ] **Step 4: Jalankan.** Run: `npm test`. Expected: semua PASS.
- [ ] **Step 5: Commit.** `git commit -m "Absensi di database"`.
- [ ] **Step 6: Terapkan ke proyek uji dan coba di laptop**

MCP `apply_migration` 0006–0007. Di `localhost:5173`: rencana kehadiran (tanpa bukti), kalender tim sebagai bangkom (keterangan admin tidak terlihat), rekap, export Excel, pengaturan saldo sebagai admin. **Berhenti**: laporkan, tunggu persetujuan Tahap 3.

---

## Tahap 3: File

### Task 11: Berkas di database dan kelengkapan aksi

**Files:**
- Create: `supabase/migrations/0008_berkas.sql`, `tests/sql/berkas.test.js`
- Modify: `tests/paritas.test.js` (hapus `todo` pada tes kelengkapan)

**Interfaces:**
- Consumes: Task 6–10.
- Produces:
  - `bk.berkas(drive_file_id text primary key, jenis text not null check (jenis in ('surat', 'tindak_lanjut', 'bukti')), dibuat timestamptz not null default bk.sekarang(), diarsip_at timestamptz)`.
  - `bk.masih_dipakai(drive_file_id text) returns boolean`: benar bila file belum akan diarsip oleh backend lama: lampiran tidak terhapus dan suratnya tidak terhapus; tindak lanjut tidak terhapus yang `file_ids`-nya memuat file itu (ikuti aturan arsip `backend/Surat.js` dan `backend/Disposisi.js` saat induknya dihapus); absensi tidak terhapus dengan `bukti_file_id` itu.
  - `bk.isi_berkas()`: mendaftarkan semua `drive_file_id` yang dirujuk tetapi belum ada di `bk.berkas`; yang tidak `masih_dipakai` langsung diberi `diarsip_at` (backend lama sudah mengarsipnya).
  - `public.berkas_izin(jsonb)` (authenticated). Payload dan jawaban:
    - `{ aksi: 'surat.uploadFile', surat_id }` → `{ oleh, max_upload_mb, surat: {...} }`
    - `{ aksi: 'tindaklanjut.uploadFile', tindak_lanjut_id }` → `{ oleh, max_upload_mb, tindak_lanjut: {...}, surat: {...} }`
    - `{ aksi: 'absensi.uploadBukti', absensi_ids }` → `{ oleh, max_upload_mb, pemilik_email, admin_emails }`
    - `{ aksi: 'drive.sinkronAkses' }` → `{ oleh }`, admin saja.
    Isinya = semua pemeriksaan yang dilakukan handler unggah lama sebelum panggilan Drive pertama (kode dan pesan sama), plus semua data yang dibutuhkan bagian Drive (jenis, tanggal surat untuk folder `<tahun>/<bulan>`, dsb.). `oleh` = id anggota pemanggil.
  - `public.berkas_catat(jsonb)` (service_role): `{ aksi, oleh, drive_file_id, nama, mime, ukuran, ...id yang sama dengan izin }`. Cek ulang `oleh` anggota aktif dan sasaran masih ada dan tidak terhapus (NOT_FOUND bila tidak), sisipkan `bk.berkas`, tulis catatan (baris `bk.surat_file`; tambah ke `bk.tindak_lanjut.file_ids` dengan `file_ids || ...` dalam satu `update`; kolom bukti di **semua** baris `absensi_ids`), catat log seperti handler lama, kembalikan `data` handler unggah lama.
  - `public.berkas_tugas(jsonb)` (service_role) → `{ arsip: [{ drive_file_id }] }`: berkas dengan `diarsip_at is null` dan tidak `masih_dipakai`.
  - `public.berkas_tandai_arsip(jsonb)` (service_role) `{ ids }` → `{ jumlah }`.
  - `public.drive_akses(jsonb)` (service_role) → `{ anggota: [{ email, role, aktif }], bukti: [{ drive_file_id, pemirsa: [email...] }] }`. Anggota: semua yang tidak terhapus. Bukti: yang masih dipakai dan belum diarsip; `pemirsa` = email pemilik bila aktif dan tidak terhapus + semua admin aktif, unik dan urut.

- [ ] **Step 1: Tulis tes yang gagal**

```js
test('izin unggah surat: anggota aktif boleh, surat terhapus ditolak NOT_FOUND');
test('izin unggah bukti: hanya pemilik atau admin');                 // BUDI untuk absensi CITRA → FORBIDDEN
test('izin sinkron akses hanya untuk admin');
test('catat lampiran surat muncul di surat.detail dan terdaftar di berkas');
test('catat bukti mengisi semua baris rentang; bukti lama yang tergantikan masuk daftar arsip');
test('catat ke data yang sudah dihapus ditolak NOT_FOUND dan tidak meninggalkan berkas');
test('daftar arsip: lampiran terhapus, surat terhapus, laporan terhapus, bukti dihapus; yang masih dipakai tidak');
test('bukti yang dipakai dua baris baru masuk daftar arsip setelah keduanya hilang');
test('tandai arsip mengeluarkan berkas dari daftar');
test('drive_akses: pemirsa bukti = pemilik aktif + admin aktif; anggota terhapus tidak muncul');
test('isi_berkas mendaftarkan file lama dan menandai yang induknya sudah terhapus');
test('anggota tidak bisa memanggil berkas_catat');                    // GalatSql kode '42501'
```

Bagian arsip dari `tests/fase1.test.js:355` dan `tests/fase2.test.js:451`, serta bagian pemirsa dari `tests/fase2.test.js:393`, masuk ke tes di atas dengan data yang sama.

- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Tulis `0008_berkas.sql`, hapus `todo` pada tes kelengkapan di `tests/paritas.test.js`.**
- [ ] **Step 4: Jalankan.** Run: `npm test`. Expected: semua PASS, termasuk 'setiap aksi lama punya fungsi database' dan tes hak panggil Task 2.
- [ ] **Step 5: Commit.** `git commit -m "Catatan file, daftar arsip, dan akses Drive di database"`.

### Task 12: Apps Script berkas

**Files:**
- Create: `berkas/appsscript.json`, `berkas/Main.js`, `berkas/Supabase.js`, `berkas/Drive.js`, `berkas/Unggah.js`, `berkas/Rapikan.js`, `tests/berkas.test.js`
- Modify: `.gitignore` (tambah `.clasp.*.json`), `SETUP.md` (sub-bagian B: Apps Script berkas uji)

**Interfaces:**
- Consumes: Task 11 (`berkas_izin`, `berkas_catat`, `berkas_tugas`, `berkas_tandai_arsip`, `drive_akses`), `berkas/PetaSheet.js`.
- Produces:
  - `appsscript.json`: `timeZone` Asia/Jakarta, V8, webapp `executeAs: USER_DEPLOYING`, `access: ANYONE_ANONYMOUS`, scope `drive`, `script.external_request`, `script.scriptapp`, `spreadsheets.readonly`.
  - `doPost(e)`: amplop sama dengan `backend/Main.js` (`{action, session, payload}` → `{ok, data}` / `{ok:false, error:{code, message}}`), `session` = token akses Supabase. Rute: `surat.uploadFile`, `tindaklanjut.uploadFile`, `absensi.uploadBukti`, `drive.sinkronAkses`; lainnya NOT_FOUND `'Aksi tidak dikenali.'`.
  - Script Properties: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `ROOT_FOLDER_ID` (wajib), `SPREADSHEET_ID` (hanya Task 14–16).
  - `rpcPengguna(token, fungsi, payload)`: header `apikey: <publishable>`, `Authorization: Bearer <token>`. `rpcServer(fungsi, payload)`: header `apikey: <secret>` saja (gateway Supabase menukarnya jadi peran service_role). Keduanya POST JSON ke `${SUPABASE_URL}/rest/v1/rpc/<fungsi>` dengan `muteHttpExceptions: true`; jawaban bukan 2xx → `createAppError` dengan aturan terjemahan yang sama dengan `galatSupabase` di tampilan.
  - `ambilFolderUtama()`: hanya dari `ROOT_FOLDER_ID`; kosong → SERVER `'ROOT_FOLDER_ID belum diisi di Script Properties.'`. Tidak pernah mencari folder berdasarkan nama dan tidak pernah membuat folder utama.
  - `siapkanFolder()`: port pemeriksaan folder di `backend/Setup.js` (menolak folder utama yang sudah dibagikan; membuat subfolder bila belum ada). `siapkanUjiCoba()`: menolak bila `ROOT_FOLDER_ID` sudah terisi; membuat folder "Aplikasi Bangkom - Uji Coba" di root Drive, menyimpan id-nya, lalu `siapkanFolder()`.
  - `Drive.js`: salin dari `backend/Drive.js` yang dibutuhkan (validasi unggah, nama file, folder surat/tindak lanjut/bukti, `moveFileToArchive`, `SHARED_SUBFOLDERS`), tanpa Spreadsheet/Db.
  - `Unggah.js`: tiap rute unggah = `izin = rpcPengguna(token, 'berkas_izin', {...})` → validasi file (ukuran ≤ `izin.max_upload_mb`) → unggah ke Drive (bukti: viewer = `pemilik_email` + `admin_emails`) → `rpcServer('berkas_catat', {...})`; bila catat gagal: pindahkan file yang baru diunggah ke Arsip, lempar ulang galatnya.
  - `Rapikan.js`: `sinkronAkses()` (rekonsiliasi dari `drive_akses`: subfolder bersama mengikuti aturan `syncMemberFolderAccess` lama untuk anggota aktif, akses yang tidak seharusnya dicabut; tiap file bukti: viewer = `pemirsa`; pemilik akun tidak pernah dicabut; kembalikan `{ warning }` berisi daftar kegagalan seperti pesan `aksesDriveGagal` lama), `rapikanArsip()` (`berkas_tugas` → pindah ke Arsip, lewati yang sudah di Arsip/terhapus → `berkas_tandai_arsip`), `rapikanTiapJam()` (keduanya, masing-masing dalam `try/catch` + `console.error`), `pasangPemicu()` (hapus pemicu lama proyek ini untuk fungsi yang sama, buat `rapikanTiapJam` tiap jam).

- [ ] **Step 1: Tulis tes yang gagal di `tests/berkas.test.js`**

Muat semua `berkas/*.js` ke satu sandbox `vm` dengan tiruan `DriveApp`, `UrlFetchApp`, `PropertiesService`, `Utilities`, `ContentService`, `ScriptApp`. Port: `tests/fase1.test.js:385`, `:425`; `tests/review.test.js:52` (lewat `siapkanFolder`); `tests/fase2.test.js:393` (bagian `SHARED_SUBFOLDERS` dan pencabutan akses, lewat `sinkronAkses`). Baru:

```js
test('tanpa ROOT_FOLDER_ID menolak bekerja dan tidak mencari folder berdasarkan nama'); // getFoldersByName tiruan melempar
test('siapkanUjiCoba menolak bila ROOT_FOLDER_ID sudah terisi');
test('catat gagal: file yang baru diunggah dipindah ke Arsip dan galat diteruskan');
test('token pengguna hanya ke berkas_izin; kunci rahasia hanya ke fungsi server');
  // panggilan berkas_izin: Authorization 'Bearer token-uji', tanpa kunci rahasia;
  // panggilan berkas_catat: apikey = kunci rahasia, tanpa Authorization
test('rapikan arsip memindah file terdaftar lalu menandainya');
test('sinkron akses menambah yang kurang, mencabut yang lebih, tidak menyentuh pemilik');
test('jawaban galat Supabase diterjemahkan sama seperti di tampilan');
```

- [ ] **Step 2: Jalankan, pastikan gagal.** Run: `node --test tests/berkas.test.js`.
- [ ] **Step 3: Tulis file `berkas/` sesuai Interfaces.**
- [ ] **Step 4: Jalankan.** Run: `npm test`. Expected: semua PASS.
- [ ] **Step 5: Commit.** `git commit -m "Apps Script ramping untuk file Drive"`.
- [ ] **Step 6: Pasang di proyek Apps Script uji (butuh keputusan user no. 2 di rancangan)**

Di `berkas/`: `clasp create --type webapp --title "Aplikasi Bangkom Berkas - Uji"` (login clasp = akun bangkom), `clasp push`. SETUP.md bagian B, untuk user: tempel `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (proyek uji) di Script Properties; jalankan `siapkanUjiCoba` lalu `pasangPemicu` dari editor dan setujui izinnya. Lalu `clasp create-deployment --description "uji"`; catat URL web app untuk Task 13. Commit `.gitignore` dan `SETUP.md`.

### Task 13: Tampilan memakai Apps Script berkas (akhir Tahap 3)

**Files:**
- Modify: `frontend/src/config.js` (`BERKAS_URL` = URL deployment uji), `frontend/src/features/anggota/AnggotaPage.jsx`

**Interfaces:**
- Consumes: Task 3 (`apiRequest`), Task 12 (`drive.sinkronAkses` → `{ warning? }`).
- Produces: setelah `anggota.create`, `anggota.update`, `anggota.toggleActive`, `anggota.delete` berhasil, `AnggotaPage` memanggil `apiRequest('drive.sinkronAkses')` tanpa menahan formulir. Ada `warning` → `setNotice({ type: 'warning', message: warning })`. Gagal → `setNotice({ type: 'warning', message: 'Akses folder Drive belum diperbarui (' + err.message + '). Sistem mencoba lagi otomatis tiap jam.' })`. Penanganan `res.warning` lama di empat tempat itu (`AnggotaPage.jsx:235-284`) diganti ini. Komponen pemberitahuan memakai yang sudah ada; ikuti aturan UI di CLAUDE.md.

- [ ] **Step 1: Ubah `config.js` dan `AnggotaPage.jsx`.**
- [ ] **Step 2: Jalankan tes dan build.** Run: `npm test` dan `cd frontend && npm run build`. Expected: PASS, build sukses.
- [ ] **Step 3: Uji ujung ke ujung di `localhost:5173` (Chrome user, proyek uji, folder uji)**
  1. Admin menambah anggota palsu → pemberitahuan tanpa peringatan; folder bersama uji dibagikan ke admin dan akun bangkom.
  2. Admin membuat surat + 2 lampiran (satu > 1 MB) → terunggah di belakang, tampil, pratinjau terbuka.
  3. Hapus satu lampiran → hilang dari daftar; jalankan `rapikanTiapJam` dari editor → file ada di Arsip uji.
  4. Akun bangkom mengisi absensi + bukti → bukti hanya bisa dibuka akun bangkom dan admin.
  5. Admin menonaktifkan akun bangkom → akses folder dan buktinya dicabut.
  6. Catat waktu: simpan surat, buka daftar, simpan absensi.
- [ ] **Step 4: Commit dan berhenti.** `git commit -m "Tampilan memakai Apps Script berkas dan sinkron akses Drive"`. Laporkan ke user, tunggu persetujuan Tahap 4.

---

## Tahap 4: Cadangan

### Task 14: Cadangan, pemulihan, dan pindah dari Spreadsheet

**Files:**
- Create: `supabase/migrations/0009_cadangan.sql`, `tests/sql/cadangan.test.js`, `berkas/Cadangan.js`, `berkas/Pindah.js`
- Modify: `berkas/Rapikan.js` (`pasangPemicu` menambah pemicu harian), `tests/berkas.test.js`, `SETUP.md` (sub-bagian C: cadangan dan pemulihan)

**Interfaces:**
- Consumes: `bk.impor`, `bk.isi_berkas`, `PETA_SHEET`, `rpcServer`.
- Produces:
  - `public.cadangan_ambil(jsonb)` (service_role) → `{ versi: 1, dibuat: bk.waktu(bk.sekarang()), tabel: { <setiap tabel dalam urutan bk.impor>: [baris to_jsonb] } }` (`sesi_login` tidak ikut).
  - `public.cadangan_pulihkan(jsonb)` (service_role): CONFLICT `'Database tujuan sudah berisi data anggota. Pemulihan hanya boleh ke database kosong.'` bila `bk.anggota` berisi baris apa pun; VALIDATION bila `versi` bukan 1; lalu `bk.impor`, `bk.isi_berkas()`; jawaban `{ jumlah: { <tabel>: n } }`.
  - `cadanganHarian()`: `rpcServer('cadangan_ambil')` → file `cadangan-YYYY-MM-DD.json` di subfolder "Cadangan" folder utama (dibuat bila belum ada). Bila folder Cadangan dibagikan ke siapa pun selain pemilik → tidak menyimpan, `console.error`. File cadangan yang lebih dari 30 hari → `setTrashed(true)`.
  - `pulihkanDariFile(fileId)`: baca JSON → `rpcServer('cadangan_pulihkan', isi)` → log jumlah.
  - `pindahkanDariSpreadsheet()`: buka `SPREADSHEET_ID`; untuk setiap sheet di `PETA_SHEET`: baris 1 = nama kolom, `getDisplayValues()`, lewati baris tanpa id → `{ versi: 1, tabel }` → `rpcServer('cadangan_pulihkan', ...)`. Log per tabel: jumlah baris di sheet dan jumlah masuk.
  - `pasangPemicu()` juga membuat `cadanganHarian` tiap hari pukul 01.00.

- [ ] **Step 1: Tulis tes yang gagal**

```js
test('cadangan lalu pulihkan ke database baru menghasilkan isi yang sama');
  // db1: isi(keSeedBaru(SEED_LAMA)); a = cadangan_ambil; db2 = bukaDb(); cadangan_pulihkan(a) sebagai service_role;
  // b = cadangan_ambil di db2; assert.deepEqual(b.tabel, a.tabel)
test('pulihkan menolak database yang sudah berisi anggota');          // kode CONFLICT
test('pulihkan menolak versi yang tidak dikenal');                      // kode VALIDATION
test('pulihkan data gaya Spreadsheet (semua teks) berhasil dan mendaftarkan berkas');
  // payload = keSeedBaru(SEED_LAMA) + versi 1; cek boolean/tanggal/jsonb benar dan file milik data terhapus sudah diarsip
```

Di `tests/berkas.test.js`:

```js
test('cadangan harian menyimpan satu file dan membuang yang lebih dari 30 hari');
test('cadangan tidak disimpan bila folder Cadangan dibagikan');
test('pindah dari Spreadsheet membaca nilai tampilan semua sheet sesuai peta dan melewati baris tanpa id');
```

- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Tulis `0009_cadangan.sql`, `Cadangan.js`, `Pindah.js`, perbarui `pasangPemicu`.**
- [ ] **Step 4: Jalankan.** Run: `npm test`. Expected: semua PASS.
- [ ] **Step 5: Commit.** `git commit -m "Cadangan harian, pemulihan, dan pindah data dari Spreadsheet"`.
- [ ] **Step 6: Coba pulihkan di proyek uji**
  1. MCP `apply_migration` 0008–0009; `clasp push` proyek uji; user menjalankan `pasangPemicu` lagi (setujui izin bila diminta).
  2. Jalankan `cadanganHarian` dari editor → ada file di folder Cadangan uji. Catat jumlah baris tiap tabel (MCP `execute_sql`).
  3. Kosongkan tabel **proyek uji** (pastikan ref `bmgnrpvehrxnsjyspgzz`): `truncate bk.sesi_login, bk.berkas, bk.log_aktivitas, bk.absensi, bk.komentar, bk.tindak_lanjut, bk.disposisi, bk.surat_file, bk.surat, bk.saldo_cuti, bk.hari_libur, bk.pengaturan, bk.anggota;`
  4. Jalankan `pulihkanDariFile(<id file tadi>)` → jumlah baris sama dengan langkah 2; login di `localhost:5173` berjalan, data tampil.
  5. Tambah sub-bagian C di SETUP.md (cara memulihkan, cara menghidupkan proyek yang dijeda). Commit. **Berhenti**: laporkan, tunggu persetujuan Tahap 5.

---

## Tahap 5: Ganti

### Task 15: Gladi bersih dengan salinan data asli

Syarat: user sudah mengizinkan data kantor di server Singapura (rancangan bagian 8 no. 1).

**Files:**
- Modify: kode yang perlu diperbaiki bila ada temuan (setiap temuan = tes baru yang mereproduksi nilai bermasalah, lalu perbaikan).

- [ ] **Step 1:** User menempel `SPREADSHEET_ID` spreadsheet "Database Bangkom" di Script Properties proyek Apps Script uji.
- [ ] **Step 2:** Kosongkan tabel proyek uji (perintah Task 14 Step 6.3).
- [ ] **Step 3:** User menjalankan `pindahkanDariSpreadsheet()` di editor proyek uji (setujui izin baca Spreadsheet). Expected: log per tabel, jumlah di sheet = jumlah masuk.
- [ ] **Step 4:** Cek di `localhost:5173` sebagai admin: daftar anggota, hari libur 2027, saldo cuti, dokumen yang ada. Bila ada nilai yang gagal atau salah: tulis tes di `tests/sql/fondasi.test.js` atau `tests/sql/cadangan.test.js` dengan nilai persis itu, perbaiki, ulangi dari Step 2.
- [ ] **Step 5:** Laporkan hasil ke user dan sepakati waktu pindah (jeda input ±30 menit). Salinan data asli di proyek uji dikosongkan setelah Task 16, dengan izin user.

### Task 16: Pindah sungguhan

Syarat: izin user di chat untuk membuat proyek asli, untuk tayang (push ke `main`), dan waktu jeda input yang sudah diumumkan user ke anggota.

**Files:**
- Modify: `frontend/src/config.js` (nilai proyek asli), `SETUP.md` (bagian akhir: arsitektur baru, jalan mundur)

- [ ] **Step 1: Buat proyek asli.** MCP `get_cost` → `confirm_cost` ($0) → `create_project` nama `bangkom`, organisasi `hrtpwxsnmjeadptzikch`, region `ap-southeast-1`. Terapkan migrasi 0001–0009 berurutan; `get_advisors` tanpa ERROR.
- [ ] **Step 2: Pengaturan dashboard proyek asli** oleh user (SETUP.md bagian A) dan verifikasi dua langkah.
- [ ] **Step 3: Jeda input dimulai** (user memberi tahu anggota).
- [ ] **Step 4: Apps Script asli.** Di `berkas/`: simpan `.clasp.json` uji sebagai `.clasp.uji.json`, ganti `scriptId` ke proyek `1-xZywfLjgipPfoKtHjATz3aOAwrsfMhP0alQ2JRRFNcsOk_I1Eis8vpk`, `clasp push` (deployment lama tetap memakai versi lamanya). User menempel `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` proyek asli di Script Properties (`ROOT_FOLDER_ID` dan `SPREADSHEET_ID` sudah ada), menjalankan `pindahkanDariSpreadsheet()` (cek log: jumlah sama), lalu `pasangPemicu()`. `clasp create-deployment --description "berkas supabase"` → URL baru.
- [ ] **Step 5: Tampilan.** `config.js`: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` proyek asli (MCP `get_publishable_keys`), `BERKAS_URL` = URL baru. Run: `npm test` dan `cd frontend && npm run build`. Expected: PASS.
- [ ] **Step 6: Tayang.** Commit; `git switch main`; `git merge --no-ff pindah-supabase`; `GCM_INTERACTIVE=never GIT_TERMINAL_PROMPT=0 git push origin main`; tunggu GitHub Actions sukses.
- [ ] **Step 7: Uji di situs asli** `https://ppsdmpu-bangkom.github.io/aplikasi-bangkom/`: login admin; data hasil pindah tampil; buat surat `[TES]` + lampiran, hapus; absensi `[TES]` + bukti, hapus; cek akses folder. Data `[TES]` di-*soft delete*; arsipnya terjadi di jam berikutnya.
- [ ] **Step 8: Selesai.** User membuka input kembali; semua anggota login ulang sekali. SETUP.md: arsitektur baru; cara admin memulihkan data yang terhapus (dashboard Supabase → Table Editor → skema `bk` → ubah `deleted` jadi `false`; filenya ada di folder Arsip dengan id yang sama); cara pulihkan cadangan; dan jalan mundur: `git revert` commit merge lalu push → situs kembali ke deployment lama + Spreadsheet (data setelah pindah tidak ikut). Deployment lama dan `backend/` tidak dihapus tanpa izin user. Tanyakan user soal mengosongkan salinan data asli di proyek uji.

Lanjutan di luar rencana ini (masing-masing butuh izin user): hapus `backend/` dan tes lamanya setelah situs stabil; hapus folder Drive uji, proyek Apps Script uji, dan `uji-coba/`.
