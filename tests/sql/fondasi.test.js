import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, aturWaktu } from '../bantu/pg.js';

let db;
before(async () => { db = await bukaDb(); });

const BARIS_TEKS = {
  id: 'a1', created_at: '2026-12-07T09:00:00+07:00', created_by: 'system', updated_at: '',
  updated_by: '', deleted: 'false', nama: 'Admin Uji', email: 'admin@example.test', role: 'admin',
  aktif: 'TRUE', foto_url: '', pref_email: '{"surat":true}'
};

test('hari_ini dan waktu memakai WIB, bukan UTC', async () => {
  await aturWaktu(db, '2026-12-07T17:30:00Z'); // 00.30 WIB, 8 Desember
  const { rows } = await db.query('select bk.hari_ini()::text h, bk.waktu(bk.sekarang()) w, bk.tgl(null) k');
  assert.deepEqual(rows[0], { h: '2026-12-08', w: '2026-12-08T00:30:00+07:00', k: '' });
  await aturWaktu(db, null);
});

test('impor menerima nilai teks gaya Spreadsheet', async () => {
  await isi(db, { tabel: { anggota: [BARIS_TEKS] } });
  const { rows } = await db.query("select aktif, pref_email->>'surat' s, updated_at, foto_url from bk.anggota");
  assert.deepEqual(rows[0], { aktif: true, s: 'true', updated_at: null, foto_url: '' });
});

test('impor menerima nilai bertipe dari cadangan', async () => {
  await isi(db, { tabel: { anggota: [{ ...BARIS_TEKS, aktif: true, updated_at: null, pref_email: { surat: true } }] } });
  const { rows } = await db.query("select count(*)::int n from bk.anggota where aktif and pref_email->>'surat' = 'true'");
  assert.equal(rows[0].n, 1);
});

test('impor memakai nilai bawaan untuk kolom yang kosong atau tidak disebut', async () => {
  await isi(db, { tabel: { anggota: [{ id: 'a2', email: 'x@example.test', aktif: '', deleted: '', nama: null, kolom_asing: 'abaikan' }] } });
  const { rows } = await db.query('select nama, aktif, deleted, created_at is not null ada from bk.anggota');
  assert.deepEqual(rows, [{ nama: '', aktif: false, deleted: false, ada: true }]);
});

test('impor mengganti isi tabel yang disebut saja', async () => {
  await isi(db, { tabel: { anggota: [BARIS_TEKS] } });
  assert.equal((await db.query('select count(*)::int n from bk.anggota')).rows[0].n, 1);
  assert.equal((await db.query('select count(*)::int n from bk.pengaturan')).rows[0].n, 4);
  await assert.rejects(isi(db, { tabel: { tidak_ada: [] } }), (e) => e.kode === 'VALIDATION');
});

test('pengaturan bawaan sama dengan backend lama', async () => {
  const { rows } = await db.query(`select bk.pengaturan('sisa_cuti_maks','') a, bk.pengaturan('max_upload_mb','') b,
    bk.pengaturan('saldo_cuti_tahunan_default','') c, bk.pengaturan('cuti_bersama_potong_saldo','') d,
    bk.pengaturan('tidak_ada','bawaan') e`);
  assert.deepEqual(rows[0], { a: '6', b: '20', c: '12', d: 'false', e: 'bawaan' });
});

test('galat membawa kode di hint', async () => {
  await assert.rejects(db.query("select bk.galat('FORBIDDEN', 'Tidak boleh.')"),
    (e) => e.hint === 'FORBIDDEN' && e.message === 'Tidak boleh.');
});

test('tabel bk dikunci RLS', async () => {
  const { rows } = await db.query(`select count(*)::int semua, count(*) filter (where not c.relrowsecurity)::int terbuka
    from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'bk' and c.relkind = 'r'`);
  assert.ok(rows[0].semua >= 4);
  assert.equal(rows[0].terbuka, 0);
});
