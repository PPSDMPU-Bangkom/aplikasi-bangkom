// Aturan persuratan (dipindah dari backend/Surat.js).
import test, { before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, aturWaktu, panggil, bukaSesi } from '../bantu/pg.js';

const orang = (id, role = 'anggota') => ({ id, nama: id, email: `${id}@example.test`, role, aktif: true });
const ADMIN = orang('admin', 'admin');
const BUDI = orang('budi');
const CITRA = orang('citra');
const galat = (kode, pesan) => (e) => e.kode === kode && (!pesan || e.pesan === pesan);

let db;
const sebagai = (u, fungsi, payload) => panggil(db, fungsi, payload, { email: u.email, sesi: `s-${u.id}` });
const surat = (id, lain = {}) => ({ id, jenis: 'masuk', nomor_surat: id, created_by: BUDI.id, ...lain });
const disposisi = (id, suratId, status, deadline = '') => ({ id, surat_id: suratId, penerima_id: CITRA.id, status, deadline });

async function siapkan(tabel = {}) {
  await isi(db, { tabel: {
    anggota: [ADMIN, BUDI, CITRA], log_aktivitas: [], surat: [], surat_file: [], disposisi: [], tindak_lanjut: [], komentar: [], ...tabel
  } });
  for (const u of [ADMIN, BUDI, CITRA]) await bukaSesi(db, u.email, `s-${u.id}`);
}
const daftar = async () => Object.fromEntries((await sebagai(ADMIN, 'surat_list', {})).items.map((s) => [s.id, s]));
const ringkas = (s) => [s.status, s.terlaksana, s.effective_deadline, s.terlambat];

before(async () => { db = await bukaDb(); });
beforeEach(async () => { await aturWaktu(db, '2026-12-07T09:00:00+07:00'); });

test('status dan terlambat untuk dokumen tanpa disposisi', async () => {
  await siapkan({ surat: [
    surat('lewat', { deadline: '2026-12-06' }),
    surat('hari-ini', { deadline: '2026-12-07' }),
    surat('selesai', { deadline: '2026-12-01', terlaksana_manual: true })
  ] });
  const s = await daftar();
  assert.deepEqual(ringkas(s.lewat), ['belum_terlaksana', false, '2026-12-06', true]);
  assert.equal(s['hari-ini'].terlambat, false); // deadline hari ini belum lewat
  assert.deepEqual(ringkas(s.selesai), ['terlaksana', true, '2026-12-01', false]);
});

test('status, deadline efektif, dan terlambat mengikuti disposisi', async () => {
  await siapkan({
    surat: [surat('a'), surat('b', { deadline: '2026-12-20' }), surat('c', { deadline: '2026-12-20' }), surat('d', { deadline: '2026-12-01' })],
    disposisi: [
      disposisi('a1', 'a', 'belum_dikerjakan', '2026-12-10'), disposisi('a2', 'a', 'proses', '2026-12-05'),
      disposisi('b1', 'b', 'belum_dikerjakan', '2026-12-04'),
      disposisi('c1', 'c', 'selesai', '2026-12-01'), disposisi('c2', 'c', 'proses', '2026-12-15'),
      disposisi('d1', 'd', 'selesai', '2026-12-01')
    ]
  });
  const s = await daftar();
  assert.deepEqual(ringkas(s.a), ['dalam_proses', false, '2026-12-05', true]);
  assert.deepEqual(ringkas(s.b), ['didisposisi', false, '2026-12-20', true]);
  assert.deepEqual([s.c.status, s.c.terlambat, s.c.disposisi_count, s.c.disposisi_selesai_count], ['dalam_proses', false, 2, 1]);
  assert.deepEqual(ringkas(s.d), ['terlaksana', true, '2026-12-01', false]);
  assert.deepEqual(s.a.penerima_nama, ['citra']);
});

test('terlambat dihitung dengan tanggal WIB', async () => {
  await siapkan({ surat: [surat('nd-1', { jenis: 'nota_dinas', deadline: '2026-12-07' })] });
  await aturWaktu(db, '2026-12-07T17:30:00Z'); // sudah 8 Desember di WIB
  for (const u of [ADMIN, BUDI, CITRA]) await bukaSesi(db, u.email, `s-${u.id}`);
  const hasil = await sebagai(ADMIN, 'surat_list', {});
  assert.equal(hasil.hari_ini, '2026-12-08');
  assert.equal(hasil.items[0].terlambat, true);
});

test('toggle terlaksana manual: bisa pada dokumen biasa, ditolak bila sudah didisposisi', async () => {
  await siapkan({ surat: [surat('bebas'), surat('s1')], disposisi: [disposisi('d1', 's1', 'belum_dikerjakan')] });
  await assert.rejects(sebagai(BUDI, 'surat_toggleterlaksana', { id: 's1', terlaksana: true }), galat('VALIDATION'));
  const ya = (await sebagai(CITRA, 'surat_toggleterlaksana', { id: 'bebas' })).item;
  assert.deepEqual([ya.terlaksana, ya.terlaksana_by_nama, ya.terlaksana_at], [true, 'citra', '2026-12-07T09:00:00+07:00']);
  const tidak = (await sebagai(CITRA, 'surat_toggleterlaksana', { id: 'bebas', terlaksana: false })).item;
  assert.deepEqual([tidak.terlaksana, tidak.terlaksana_by, tidak.terlaksana_at], [false, '', '']);
});

test('tahun dokumen dan peringatan nomor ganda', async () => {
  await siapkan();
  const masuk = { jenis: 'masuk', nomor_surat: 'UM.001/2025', tanggal_surat: '2025-12-30', tanggal_terima_kirim: '2026-01-03', asal_tujuan: 'Biro Uji', perihal: 'Undangan' };
  const satu = await sebagai(BUDI, 'surat_create', masuk);
  assert.equal(satu.item.tahun, '2026');
  assert.equal(satu.warning, '');
  assert.deepEqual([satu.item.created_by, satu.item.created_by_nama, satu.item.sifat], ['budi', 'budi', 'Biasa']);
  const dua = await sebagai(BUDI, 'surat_create', { ...masuk, nomor_surat: ' um.001/2025 ' });
  assert.match(dua.warning, /sudah pernah dicatat.*Dokumen tetap disimpan/);
  const sk = await sebagai(BUDI, 'surat_create', { jenis: 'sk', nomor_surat: 'KP-10/2026', tanggal_surat: '2026-06-12', tanggal_terima_kirim: '2026-07-01', perihal: 'Penetapan Tim' });
  assert.deepEqual([sk.item.tahun, sk.item.tanggal_terima_kirim, sk.item.asal_tujuan], ['2026', '', '']);
  const ubah = await sebagai(CITRA, 'surat_update', { ...masuk, id: dua.item.id });
  assert.match(ubah.warning, /Perubahan tetap disimpan/);
  assert.equal(ubah.item.updated_by, 'citra');
});

test('isian surat yang salah ditolak dengan pesan lama', async () => {
  await siapkan();
  const dasar = { jenis: 'masuk', nomor_surat: '1', tanggal_surat: '2026-12-01', tanggal_terima_kirim: '2026-12-01', asal_tujuan: 'X', perihal: 'Y' };
  for (const [ubahan, pesan] of [
    [{ jenis: 'aneh' }, 'Jenis dokumen tidak valid.'],
    [{ nomor_surat: '  ' }, 'Nomor surat wajib diisi.'],
    [{ tanggal_surat: '2026-02-30' }, 'Tanggal surat wajib diisi dengan format YYYY-MM-DD.'],
    [{ tanggal_terima_kirim: '' }, 'Tanggal diterima wajib diisi dengan format YYYY-MM-DD.'],
    [{ asal_tujuan: '' }, 'Asal surat wajib diisi.'],
    [{ perihal: '' }, 'Perihal wajib diisi.'],
    [{ sifat: 'Santai' }, 'Sifat dokumen tidak valid.'],
    [{ deadline: 'besok' }, 'Format deadline harus YYYY-MM-DD.'],
    [{ jenis: 'keluar', balasan_dari_id: 'tidak-ada' }, 'Surat masuk yang dibalas tidak ditemukan.']
  ]) {
    await assert.rejects(sebagai(BUDI, 'surat_create', { ...dasar, ...ubahan }), galat('VALIDATION', pesan), pesan);
  }
  await assert.rejects(sebagai(BUDI, 'surat_list', { jenis: 'aneh' }), galat('VALIDATION', 'Filter jenis dokumen tidak valid.'));
  await assert.rejects(sebagai(BUDI, 'surat_detail', {}), galat('VALIDATION', 'ID dokumen wajib diisi.'));
});

test('hak hapus dokumen dan lampiran; hapus = soft delete berikut turunannya', async () => {
  await siapkan({
    surat: [surat('s1')],
    surat_file: [{ id: 'f1', surat_id: 's1', nama: 'scan.pdf', created_by: BUDI.id }, { id: 'f2', surat_id: 's1', nama: 'dua.pdf', created_by: BUDI.id }],
    disposisi: [disposisi('d1', 's1', 'proses')],
    tindak_lanjut: [{ id: 't1', surat_id: 's1', disposisi_id: 'd1', isi: 'x' }],
    komentar: [{ id: 'k1', surat_id: 's1', isi: 'x' }]
  });
  await assert.rejects(sebagai(CITRA, 'surat_deletefile', { id: 'f1' }), galat('FORBIDDEN'));
  await assert.rejects(sebagai(CITRA, 'surat_delete', { id: 's1' }), galat('FORBIDDEN'));
  assert.deepEqual(await sebagai(BUDI, 'surat_deletefile', { id: 'f1' }), { deleted: true, id: 'f1', warning: '' });
  assert.deepEqual(await sebagai(ADMIN, 'surat_delete', { id: 's1' }), { deleted: true, id: 's1', warning: '' });
  for (const tabel of ['surat', 'surat_file', 'disposisi', 'tindak_lanjut', 'komentar']) {
    const { rows } = await db.query(`select count(*)::int n, count(*) filter (where deleted)::int d from bk.${tabel}`);
    assert.equal(rows[0].d, rows[0].n, tabel); // semua masih ada, bertanda terhapus
  }
  await assert.rejects(sebagai(ADMIN, 'surat_detail', { id: 's1' }), galat('NOT_FOUND', 'Dokumen tidak ditemukan.'));
  await assert.rejects(sebagai(ADMIN, 'surat_deletefile', { id: 'f2' }), galat('NOT_FOUND', 'File tidak ditemukan.'));
});

test('surat keluar tetap bisa diubah walau surat masuk yang dibalas sudah dihapus', async () => {
  await siapkan({ surat: [surat('m1', { deleted: true }), surat('k1', { jenis: 'keluar', balasan_dari_id: 'm1' })] });
  const isian = { id: 'k1', nomor_surat: '02', tanggal_surat: '2026-12-01', tanggal_terima_kirim: '2026-12-01', asal_tujuan: 'Biro Uji', perihal: 'Balasan', balasan_dari_id: 'm1' };
  assert.equal((await sebagai(BUDI, 'surat_update', isian)).item.balasan_dari_id, 'm1');
  await assert.rejects(sebagai(BUDI, 'surat_update', { ...isian, balasan_dari_id: 'tidak-ada' }), galat('VALIDATION'));
});

test('pengaturan batas unggah yang ngawur kembali ke 20 MB', async () => {
  await siapkan();
  for (const [nilai, hasil] of [['abc', 20], ['0', 20], ['99', 20], ['5', 5]]) {
    await isi(db, { tabel: { pengaturan: [{ kunci: 'max_upload_mb', nilai }] } });
    assert.equal((await sebagai(BUDI, 'surat_list', {})).max_upload_mb, hasil, nilai);
  }
});

test('log berisi teks biasa tidak merusak riwayat', async () => {
  await siapkan({ surat: [surat('s1')], log_aktivitas: [
    { id: 'l1', aksi: 'login', entitas: 'Users', entitas_id: 'budi', detail: 'Masuk ke aplikasi' }
  ] });
  assert.deepEqual((await sebagai(BUDI, 'surat_detail', { id: 's1' })).riwayat, []);
});

test('perubahan surat muncul di riwayat dengan kalimat yang sama', async () => {
  await siapkan();
  const { item } = await sebagai(BUDI, 'surat_create', { jenis: 'sk', nomor_surat: '1', tanggal_surat: '2026-12-01', perihal: 'Y' });
  await sebagai(CITRA, 'surat_toggleterlaksana', { id: item.id });
  const { riwayat } = await sebagai(ADMIN, 'surat_detail', { id: item.id });
  assert.deepEqual(riwayat.map((r) => [r.pelaku_nama, r.ringkasan]), [
    ['budi', 'Mencatat dokumen'],
    ['citra', 'Menandai dokumen Terlaksana']
  ]);
});
