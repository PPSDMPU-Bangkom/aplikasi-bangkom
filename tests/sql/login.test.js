import test, { before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, aturWaktu, panggil, bukaSesi } from '../bantu/pg.js';

const ADMIN = { id: 'a-admin', nama: 'Admin Uji', email: 'admin@example.test', role: 'admin', aktif: true };
const BUDI = { id: 'a-budi', nama: 'Budi Uji', email: 'budi@example.test', role: 'anggota', aktif: true };
const budi = (sesi, lain = {}) => ({ email: BUDI.email, sesi, ...lain });
const tolak = (e) => e.kode === 'UNAUTHORIZED';

let db;
before(async () => { db = await bukaDb(); });
beforeEach(async () => {
  await aturWaktu(db, null);
  await isi(db, { tabel: { anggota: [ADMIN, BUDI], log_aktivitas: [] } });
});

test('anggota aktif bisa login lalu auth.me', async () => {
  const masuk = await panggil(db, 'auth_login', {}, { email: 'BUDI@example.test', sesi: 's-budi' });
  assert.equal(masuk.user.id, 'a-budi');
  const saya = await panggil(db, 'auth_me', {}, budi('s-budi'));
  assert.equal(saya.user.email, BUDI.email);
  assert.equal(saya.user.aktif, true);
  assert.deepEqual(saya.user.pref_email, {});
  const log = await db.query("select user_id, aksi, entitas, entitas_id, detail from bk.log_aktivitas");
  assert.deepEqual(log.rows, [{ user_id: 'a-budi', aksi: 'login', entitas: 'Users', entitas_id: 'a-budi', detail: 'Masuk ke aplikasi' }]);
});

test('session_exp adalah 7 hari sejak sesi dibuat', async () => {
  await aturWaktu(db, '2026-12-01T00:00:00Z');
  await panggil(db, 'auth_login', {}, budi('s-exp'));
  const saya = await panggil(db, 'auth_me', {}, budi('s-exp'));
  assert.equal(saya.session_exp, Date.parse('2026-12-08T00:00:00Z'));
});

test('belum memanggil auth_login ditolak', async () => {
  await assert.rejects(panggil(db, 'auth_me', {}, budi('tanpa-login')), tolak);
});

test('email asing, nonaktif, atau terhapus ditolak', async () => {
  await assert.rejects(panggil(db, 'auth_login', {}, { email: 'asing@example.test' }), tolak);
  await db.query("update bk.anggota set aktif = false where id = 'a-budi'");
  await assert.rejects(panggil(db, 'auth_login', {}, budi('s')), tolak);
  await db.query("update bk.anggota set aktif = true, deleted = true where id = 'a-budi'");
  await assert.rejects(panggil(db, 'auth_login', {}, budi('s')), tolak);
});

test('dinonaktifkan di tengah sesi langsung ditolak', async () => {
  await panggil(db, 'auth_login', {}, budi('s-tengah'));
  await db.query("update bk.anggota set aktif = false where id = 'a-budi'");
  await assert.rejects(panggil(db, 'auth_me', {}, budi('s-tengah')), tolak);
});

test('login selain Google ditolak', async () => {
  await assert.rejects(panggil(db, 'auth_login', {}, budi('s', { provider: 'email' })), tolak);
});

test('sesi milik anggota lain tidak bisa dipakai', async () => {
  await bukaSesi(db, ADMIN.email, 's-admin');
  await assert.rejects(panggil(db, 'auth_me', {}, budi('s-admin')), tolak);
  await assert.rejects(panggil(db, 'auth_login', {}, budi('s-admin')), tolak);
});

test('sesi lewat 7 hari ditolak dan login ulang tidak memperpanjang', async () => {
  await aturWaktu(db, '2026-12-01T00:00:00Z');
  await panggil(db, 'auth_login', {}, budi('s1'));
  await aturWaktu(db, '2026-12-07T23:59:00Z');
  await panggil(db, 'auth_me', {}, budi('s1'));
  await aturWaktu(db, '2026-12-08T00:00:01Z');
  await assert.rejects(panggil(db, 'auth_me', {}, budi('s1')), tolak);
  await assert.rejects(panggil(db, 'auth_login', {}, budi('s1')), tolak);
  // Login anggota lain jauh sesudahnya tidak boleh "membersihkan" sesi lama.
  await aturWaktu(db, '2026-12-30T00:00:00Z');
  await panggil(db, 'auth_login', {}, { email: ADMIN.email, sesi: 's-admin-baru' });
  await assert.rejects(panggil(db, 'auth_login', {}, budi('s1')), tolak);
});

test('email diganti admin memutus akses saat itu juga', async () => {
  await panggil(db, 'auth_login', {}, budi('s2'));
  await db.query("update bk.anggota set email = 'budi.baru@example.test' where id = 'a-budi'");
  await assert.rejects(panggil(db, 'auth_me', {}, budi('s2')), tolak);
});

test('foto profil hanya diambil dari alamat Google', async () => {
  await panggil(db, 'auth_login', {}, budi('f1', { meta: { avatar_url: 'https://jahat.example/x.png' } }));
  assert.equal((await db.query("select foto_url from bk.anggota where id = 'a-budi'")).rows[0].foto_url, '');
  const masuk = await panggil(db, 'auth_login', {}, budi('f2', { meta: { avatar_url: 'https://lh3.googleusercontent.com/a/foto' } }));
  assert.equal(masuk.user.foto_url, 'https://lh3.googleusercontent.com/a/foto');
});

test('hook pendaftaran menolak email asing dan menerima anggota aktif', async () => {
  const hook = async (email) => (await db.query('select public.hook_sebelum_user_dibuat($1::jsonb) h',
    [JSON.stringify({ user: { email } })])).rows[0].h;
  assert.equal((await hook('asing@example.test')).error.http_code, 403);
  assert.equal((await hook(null)).error.http_code, 403);
  assert.deepEqual(await hook('Admin@Example.test'), {});
});

test('hak panggil semua fungsi public dan skema bk tertutup', async () => {
  const SERVER = ['berkas_catat', 'berkas_tugas', 'berkas_tandai_arsip', 'drive_akses', 'cadangan_ambil', 'cadangan_pulihkan', 'email_pengingat', 'email_ambil', 'email_lapor', 'agenda_catatfile', 'pustaka_catatfile', 'wfh_catatfile', 'kegiatan_catatfile'];
  const { rows } = await db.query(`select p.oid::regprocedure::text sig, p.proname nama, p.prosecdef def,
      coalesce(array_to_string(p.proconfig, ','), '') conf
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`);
  assert.ok(rows.length >= 3);
  const boleh = async (peran, sig) =>
    (await db.query("select has_function_privilege($1, $2, 'execute') b", [peran, sig])).rows[0].b;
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
