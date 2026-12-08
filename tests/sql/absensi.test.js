// Absensi / rencana kehadiran (dipindah dari backend/Absensi.js).
import test, { before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, aturWaktu, panggil, bukaSesi } from '../bantu/pg.js';

const orang = (id, lain = {}) => ({ id, nama: id, email: `${id}@example.test`, role: 'anggota', aktif: true, ...lain });
const ADMIN = orang('admin', { role: 'admin' });
const BUDI = orang('budi');
const CITRA = orang('citra');
const LIBUR = [
  { id: 'hl1', tanggal: '2026-12-24', jenis: 'cuti_bersama', nama: 'Natal' },
  { id: 'hl2', tanggal: '2026-12-25', jenis: 'libur', nama: 'Natal' }
];
const galat = (kode, pesan) => (e) => e.kode === kode && (!pesan || e.pesan === pesan);

let db;
const sebagai = (u, fungsi, payload) => panggil(db, fungsi, payload, { email: u.email, sesi: `s-${u.id}` });
const ambil = async (sql, nilai) => (await db.query(sql, nilai)).rows;
const logTerakhir = async () =>
  (await ambil("select aksi, entitas_id, detail from bk.log_aktivitas where entitas = 'Absensi' order by urut desc limit 1"))
    .map((l) => ({ ...l, detail: JSON.parse(l.detail) }))[0];

async function siapkan(tabel = {}) {
  await isi(db, { tabel: {
    anggota: [ADMIN, BUDI, CITRA], pengaturan: [], hari_libur: LIBUR, saldo_cuti: [], absensi: [], log_aktivitas: [], ...tabel
  } });
  for (const u of [ADMIN, BUDI, CITRA]) await bukaSesi(db, u.email, `s-${u.id}`);
}

before(async () => { db = await bukaDb(); });
beforeEach(async () => { await aturWaktu(db, '2026-12-07T09:00:00+07:00'); });

test('rentang tanggal melewati akhir pekan/libur, mendukung pilih hari & centang hari libur', async () => {
  await siapkan();
  const rentang = async (mulai, selesai, status, hari = [], termasuk = false) => (await ambil(
    'select array(select to_char(t, \'YYYY-MM-DD\') from unnest(r.tanggal) t) tanggal, r.dilewati from bk.rentang_tanggal($1, $2, $3::jsonb, $4, $5) r',
    [mulai, selesai, JSON.stringify(hari), status, termasuk]))[0];
  assert.deepEqual(await rentang('2026-12-21', '2026-12-28', 'WFO'),
    { tanggal: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28'], dilewati: 4 });
  assert.deepEqual((await rentang('2026-12-24', '2026-12-26', 'WFO', [], true)).tanggal, []);
  assert.deepEqual((await rentang('2026-12-24', '2026-12-26', 'Dinas Luar', [], true)).tanggal, ['2026-12-24', '2026-12-25', '2026-12-26']);
  assert.deepEqual((await rentang('2026-12-25', '2026-12-26', 'Tugas Belajar', [], true)).tanggal, ['2026-12-25', '2026-12-26']);
  assert.deepEqual(await rentang('2026-12-01', '2026-12-31', 'WFH', [5]),
    { tanggal: ['2026-12-04', '2026-12-11', '2026-12-18'], dilewati: 1 });
  // Angka hari di luar 0..6 diabaikan; bila tak ada yang tersisa, semua hari dipakai.
  assert.equal((await rentang('2026-12-21', '2026-12-23', 'WFO', [9])).tanggal.length, 3);
});

test('isian absensi yang salah ditolak tanpa menyimpan apa pun', async () => {
  await siapkan();
  const simpan = (p) => sebagai(BUDI, 'absensi_save', { tanggal_mulai: '2026-12-21', status: 'WFO', ...p });
  await assert.rejects(simpan({ status: 'Bolos' }), galat('VALIDATION', 'Status kehadiran tidak valid.'));
  await assert.rejects(simpan({ status: 'Cuti' }), galat('VALIDATION', 'Pilih jenis cuti yang valid.'));
  await assert.rejects(simpan({ tanggal_mulai: '' }), galat('VALIDATION', 'Tanggal mulai wajib diisi dengan format YYYY-MM-DD.'));
  await assert.rejects(simpan({ tanggal_selesai: '2026-13-01' }), galat('VALIDATION', 'Tanggal selesai tidak valid (format YYYY-MM-DD).'));
  await assert.rejects(simpan({ tanggal_selesai: '2026-12-20' }), galat('VALIDATION', 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.'));
  await assert.rejects(simpan({ tanggal_selesai: '2027-12-31' }), galat('VALIDATION', 'Rentang tanggal maksimal 366 hari dalam satu kali pengisian.'));
  await assert.rejects(simpan({ tanggal_mulai: '2026-12-26' }), galat('VALIDATION', 'Tidak ada hari kerja yang cocok pada tanggal atau rentang yang dipilih.'));
  await assert.rejects(simpan({ tanggal_mulai: '2026-12-26', status: 'Dinas Luar' }), (e) => e.pesan.includes('Termasuk hari libur'));
  await assert.rejects(simpan({ user_id: 'tidak-ada' }), galat('FORBIDDEN'));
  await assert.rejects(sebagai(ADMIN, 'absensi_save', { user_id: 'tidak-ada', tanggal: '2026-12-21', status: 'WFO' }), galat('NOT_FOUND'));
  await assert.rejects(sebagai(BUDI, 'absensi_list', { bulan: '2026' }), galat('VALIDATION', 'Format bulan harus YYYY-MM.'));
  assert.deepEqual(await ambil('select count(*)::int n from bk.absensi'), [{ n: 0 }]);
});

test('saldo cuti tidak cukup memberi peringatan tetapi tetap disimpan', async () => {
  await siapkan({ saldo_cuti: [{ id: 'sc1', user_id: 'budi', tahun: 2026, saldo_awal: 1, sisa_tahun_lalu: 0, updated_at: '2026-12-01T09:00:00+07:00' }] });
  const res = await sebagai(BUDI, 'absensi_save',
    { tanggal_mulai: '2026-12-21', tanggal_selesai: '2026-12-23', status: 'Cuti', jenis_cuti: 'Tahunan' });
  assert.deepEqual([res.saved_count, res.created_count, res.updated_count, res.saldo['2026'].sisa], [3, 3, 0, -2]);
  assert.equal(res.warning, 'Peringatan: Sisa saldo Cuti Tahunan 2026 Anda tidak mencukupi (menjadi -2 hari). Data tetap disimpan.');
  // Sisa negatif tidak membuat bawaan 2027 negatif.
  const { items } = await sebagai(BUDI, 'saldocuti_list', { tahun: 2027 });
  assert.deepEqual([items[0].sisa_tahun_lalu, items[0].total_hak], [0, 12]);
});

test('simpan dua kali untuk tanggal yang sama tetap satu baris', async () => {
  await siapkan();
  const satu = await sebagai(BUDI, 'absensi_save', { tanggal: '2026-12-21', status: 'WFO' });
  const dua = await sebagai(BUDI, 'absensi_save', { tanggal: '2026-12-21', status: 'WFH', keterangan: ' di rumah ' });
  assert.deepEqual(dua.ids, satu.ids);
  assert.deepEqual([dua.created_count, dua.updated_count, dua.items[0].status, dua.items[0].keterangan], [0, 1, 'WFH', 'di rumah']);
  assert.deepEqual(await ambil('select count(*)::int n from bk.absensi'), [{ n: 1 }]);
  assert.deepEqual([(await logTerakhir()).aksi, (await logTerakhir()).entitas_id], ['update', satu.ids[0]]);
});

test('anggota hanya milik sendiri; admin boleh milik orang lain dan tercatat', async () => {
  await siapkan();
  await assert.rejects(sebagai(BUDI, 'absensi_save', { user_id: 'citra', tanggal: '2026-12-08', status: 'WFO' }), galat('FORBIDDEN'));
  const res = await sebagai(ADMIN, 'absensi_save', { user_id: 'citra', tanggal: '2026-12-04', status: 'Sakit', keterangan: 'Demam' });
  assert.equal(res.saved_count, 1);
  const { detail } = await logTerakhir();
  assert.deepEqual([detail.oleh_admin, detail.tanggal_lewat, detail.target_user_id, detail.target_user_nama], [true, true, 'citra', 'citra']);
  await assert.rejects(sebagai(BUDI, 'absensi_delete', { id: res.ids[0] }),
    galat('FORBIDDEN', 'Anda hanya dapat menghapus rencana kehadiran milik sendiri.'));
  await assert.rejects(sebagai(BUDI, 'absensi_deletebukti', { id: res.ids[0] }), galat('FORBIDDEN'));
  assert.deepEqual(await sebagai(CITRA, 'absensi_delete', { id: res.ids[0] }), { deleted: true, id: res.ids[0], warning: '' });
  await assert.rejects(sebagai(CITRA, 'absensi_delete', { id: res.ids[0] }), galat('NOT_FOUND', 'Data absensi tidak ditemukan.'));
  // Setelah dihapus, tanggal itu bisa diisi lagi (baris baru, yang lama tetap tersimpan).
  assert.equal((await sebagai(CITRA, 'absensi_save', { tanggal: '2026-12-04', status: 'WFO' })).created_count, 1);
  assert.deepEqual(await ambil('select count(*)::int n, count(*) filter (where deleted)::int d from bk.absensi'), [{ n: 2, d: 1 }]);
});

test('pukul 00.30 WIB, tanggal kemarin sudah dihitung tanggal lewat', async () => {
  await aturWaktu(db, '2026-12-07T17:30:00Z'); // 8 Desember WIB
  await siapkan();
  await sebagai(BUDI, 'absensi_save', { tanggal: '2026-12-07', status: 'WFO' });
  assert.equal((await logTerakhir()).detail.tanggal_lewat, true);
  await sebagai(BUDI, 'absensi_save', { tanggal: '2026-12-08', status: 'WFO' });
  assert.equal((await logTerakhir()).detail.tanggal_lewat, false);
  assert.equal((await sebagai(BUDI, 'absensi_list', {})).hari_ini, '2026-12-08');
});

test('privasi: keterangan dan bukti hanya dikirim ke pemilik data dan admin', async () => {
  await siapkan({ absensi: [{
    id: 'abs-1', user_id: 'budi', tanggal: '2026-12-08', status: 'Cuti', jenis_cuti: 'Alasan Penting', keterangan: 'Keperluan pribadi',
    bukti_file_id: 'drv-1', bukti_nama: 'surat.pdf', bukti_mime: 'application/pdf', bukti_ukuran: 12345
  }] });
  const lihat = async (u) => (await sebagai(u, 'absensi_list', { bulan: '2026-12' })).items[0];
  const citra = await lihat(CITRA);
  assert.deepEqual([citra.status, citra.jenis_cuti, citra.can_view_private, citra.can_edit], ['Cuti', 'Alasan Penting', false, false]);
  assert.equal('keterangan' in citra, false);
  assert.equal('bukti' in citra, false);
  for (const u of [BUDI, ADMIN]) {
    const item = await lihat(u);
    assert.equal(item.keterangan, 'Keperluan pribadi');
    assert.deepEqual(item.bukti, { drive_file_id: 'drv-1', nama: 'surat.pdf', mime: 'application/pdf', ukuran: 12345 });
  }
});

test('bukti: tetap menempel saat diubah, lepas saat diminta atau lewat hapus bukti', async () => {
  const baris = (id, tanggal) => ({
    id, user_id: 'budi', tanggal, status: 'Sakit', bukti_file_id: 'drv-1', bukti_nama: 'a.pdf', bukti_mime: 'application/pdf', bukti_ukuran: 10
  });
  await siapkan({ absensi: [baris('a1', '2026-12-21'), baris('a2', '2026-12-22')] });
  assert.equal((await sebagai(BUDI, 'absensi_save', { tanggal: '2026-12-21', status: 'Sakit' })).items[0].bukti.drive_file_id, 'drv-1');
  assert.equal((await sebagai(BUDI, 'absensi_save', { tanggal: '2026-12-21', status: 'Sakit', hapus_bukti: true })).items[0].bukti, null);
  assert.deepEqual(await sebagai(BUDI, 'absensi_deletebukti', { id: 'a2' }), { deleted: true, id: 'a2', warning: '' });
  assert.deepEqual((await logTerakhir()).aksi, 'delete_bukti');
  assert.deepEqual(await sebagai(BUDI, 'absensi_deletebukti', { id: 'a2' }), { deleted: true, id: 'a2', warning: '' });
  assert.deepEqual(await ambil("select count(*)::int n from bk.absensi where bukti_file_id = '' and bukti_ukuran is null"), [{ n: 2 }]);
});
