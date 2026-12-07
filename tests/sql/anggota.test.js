// Aturan kelola anggota (dipindah dari backend/Anggota.js).
import test, { before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, aturWaktu, panggil, bukaSesi } from '../bantu/pg.js';

const A = { id: 'a', nama: 'Aa Uji', email: 'a@example.test', role: 'admin', aktif: true, created_at: '2026-01-01T00:00:00+07:00' };
const B = { id: 'b', nama: 'Bb Uji', email: 'b@example.test', role: 'admin', aktif: false, created_at: '2026-01-02T00:00:00+07:00' };
const C = { id: 'c', nama: 'Cc Uji', email: 'c@example.test', role: 'anggota', aktif: true, created_at: '2026-01-03T00:00:00+07:00' };
const sebagai = (u) => ({ email: u.email, sesi: `s-${u.id}` });
const galat = (kode, pesan) => (e) => e.kode === kode && (!pesan || e.pesan === pesan);

let db;
const panggilAdmin = (fungsi, payload) => panggil(db, fungsi, payload, sebagai(A));
before(async () => { db = await bukaDb(); });
beforeEach(async () => {
  await aturWaktu(db, null);
  await isi(db, { tabel: { anggota: [A, B, C], log_aktivitas: [] } });
  await bukaSesi(db, A.email, 's-a');
  await bukaSesi(db, C.email, 's-c');
});

test('admin aktif terakhir tidak bisa diturunkan', async () => {
  await assert.rejects(panggilAdmin('anggota_update', { id: 'a', nama: 'Aa', role: 'anggota' }),
    galat('VALIDATION', 'Tidak dapat mengubah peran karena harus ada minimal satu admin aktif.'));
});

test('admin nonaktif boleh diturunkan walau admin aktif tinggal satu', async () => {
  const hasil = await panggilAdmin('anggota_update', { id: 'b', nama: 'Bb', role: 'anggota' });
  assert.equal(hasil.item.role, 'anggota');
  assert.equal(hasil.warning, '');
});

test('dinonaktifkan atau dihapus membuat sesinya langsung ditolak', async () => {
  const mati = await panggilAdmin('anggota_toggleactive', { id: 'c' });
  assert.equal(mati.item.aktif, false);
  await assert.rejects(panggil(db, 'auth_me', {}, sebagai(C)), galat('UNAUTHORIZED'));
  await panggilAdmin('anggota_toggleactive', { id: 'c' });
  assert.deepEqual(await panggilAdmin('anggota_delete', { id: 'c' }), { deleted: true, id: 'c', warning: '' });
  await assert.rejects(panggil(db, 'auth_me', {}, sebagai(C)), galat('UNAUTHORIZED'));
  const { rows } = await db.query("select aktif, deleted from bk.anggota where id = 'c'");
  assert.deepEqual(rows[0], { aktif: false, deleted: true }); // soft delete
});

test('email dinormalkan, yang tidak valid atau ganda ditolak', async () => {
  const baru = await panggilAdmin('anggota_create', { nama: '\u00a0 Nama Uji \n\t\ufeff', email: '  Nama.User@Example.TEST ' });
  assert.equal(baru.item.email, 'nama.user@example.test');
  assert.equal(baru.item.nama, 'Nama Uji');
  assert.equal(baru.item.role, 'anggota');
  assert.equal(baru.item.aktif, true);
  assert.deepEqual(baru.item.pref_email, { disposisi_baru: true, pengingat_deadline: true, komentar_baru: true, pengingat_agenda: true });
  for (const email of ['bukan-email', '']) {
    await assert.rejects(panggilAdmin('anggota_create', { nama: 'Xx', email }), galat('VALIDATION', 'Format alamat email tidak valid.'));
  }
  await assert.rejects(panggilAdmin('anggota_create', { nama: 'Xx', email: 'NAMA.user@example.test' }),
    galat('VALIDATION', 'Email tersebut sudah terdaftar.'));
  await assert.rejects(panggilAdmin('anggota_create', { nama: 'X', email: 'x@example.test' }),
    galat('VALIDATION', 'Nama anggota minimal 2 karakter.'));
});

test('email yang sudah dihapus boleh didaftarkan lagi, sesi lamanya tetap mati', async () => {
  await panggilAdmin('anggota_delete', { id: 'c' });
  await panggilAdmin('anggota_create', { nama: 'Cc Baru', email: C.email });
  await assert.rejects(panggil(db, 'auth_me', {}, sebagai(C)), galat('UNAUTHORIZED'));
});

test('akun sendiri tidak bisa dinonaktifkan atau dihapus', async () => {
  await assert.rejects(panggilAdmin('anggota_toggleactive', { id: 'a' }), galat('VALIDATION', 'Anda tidak dapat menonaktifkan akun sendiri.'));
  await assert.rejects(panggilAdmin('anggota_delete', { id: 'a' }), galat('VALIDATION', 'Anda tidak dapat menghapus akun sendiri.'));
  await assert.rejects(panggilAdmin('anggota_delete', { id: 'tidak-ada' }), galat('NOT_FOUND', 'Anggota tidak ditemukan.'));
});

test('anggota biasa ditolak untuk keempat aksi admin', async () => {
  for (const [fungsi, payload] of [
    ['anggota_create', { nama: 'Zz', email: 'z@example.test' }],
    ['anggota_update', { id: 'a', nama: 'Aa', role: 'admin' }],
    ['anggota_toggleactive', { id: 'a' }],
    ['anggota_delete', { id: 'a' }]
  ]) {
    await assert.rejects(panggil(db, fungsi, payload, sebagai(C)), galat('FORBIDDEN'), fungsi);
  }
});

test('waktu login terakhir hanya untuk admin, dari log login terbaru', async () => {
  const log = (id, aksi, waktu) => ({ id, aksi, entitas: 'Users', entitas_id: 'a', created_at: waktu });
  await isi(db, { tabel: { log_aktivitas: [
    log('1', 'login', '2026-12-07T10:00:00+07:00'),
    log('2', 'login', '2026-12-07T09:00:00+07:00'),
    log('3', 'update', '2026-12-08T00:00:00+07:00')
  ] } });
  const admin = (await panggilAdmin('anggota_list', {})).items;
  assert.deepEqual(admin.map((u) => u.terakhir_login), ['2026-12-07T10:00:00+07:00', '', '']);
  const biasa = (await panggil(db, 'anggota_list', {}, sebagai(C))).items;
  assert.equal('terakhir_login' in biasa[0], false);
});

test('perubahan anggota tercatat di log', async () => {
  const { item } = await panggilAdmin('anggota_create', { nama: 'Dd Uji', email: 'd@example.test', role: 'admin' });
  await panggilAdmin('anggota_toggleactive', { id: item.id });
  await panggilAdmin('anggota_delete', { id: item.id });
  const { rows } = await db.query('select aksi, entitas, user_id, entitas_id from bk.log_aktivitas order by urut');
  assert.deepEqual(rows.map((r) => r.aksi), ['create', 'deactivate', 'delete']);
  assert.ok(rows.every((r) => r.entitas === 'Users' && r.user_id === 'a' && r.entitas_id === item.id));
});
