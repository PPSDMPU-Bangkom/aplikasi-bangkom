// Kegiatan penyelenggaraan: simpan, file berjenis, hak hapus, agenda penugasan, arsip gabungan, cari, sampah.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, panggil, bukaSesi, aturWaktu } from '../bantu/pg.js';

const orang = (id, extra = {}) => ({ id, nama: id.toUpperCase(), email: `${id}@example.test`, role: 'anggota', aktif: true, ...extra });
const sebagai = (db, id, fungsi, payload = {}) => panggil(db, fungsi, payload, { email: `${id}@example.test`, sesi: `s-${id}` });
const server = (db, fungsi, payload = {}) => panggil(db, fungsi, payload, { peran: 'service_role' });
const ditolak = (janji, kode) => assert.rejects(janji, (e) => e.kode === kode);

async function siapkan() {
  const db = await bukaDb();
  await aturWaktu(db, '2026-12-09T09:00:00+07:00');
  await isi(db, { tabel: {
    anggota: [orang('admin', { role: 'admin' }), orang('ani'), orang('budi')],
    surat: [{ id: 's-1', jenis: 'masuk', nomor_surat: '1/UJI', perihal: 'Undangan', tahun: 2026 }],
    surat_file: [{ id: 'sf-1', surat_id: 's-1', drive_file_id: 'drv-s', nama: 'surat.pdf', mime: 'application/pdf', ukuran: 5 }]
  } });
  for (const id of ['admin', 'ani', 'budi']) await bukaSesi(db, `${id}@example.test`, `s-${id}`);
  return db;
}

const DASAR = { nama: 'Diklat Instruktur', jenis: 'Diklat', tanggal_mulai: '2026-11-18', tanggal_selesai: '2026-12-01',
  tempat: 'PPSDMPU', jumlah_peserta: '25', asal_peserta: 'UPT Bandara', panitia_ids: ['ani'], surat_ids: ['s-1'] };
const buat = async (db, extra = {}, oleh = 'ani') => (await sebagai(db, oleh, 'kegiatan_save', { ...DASAR, ...extra })).item;
const berkas = (db, id, n, kategori, lain = {}) => server(db, 'kegiatan_catatfile', {
  oleh: 'ani', kegiatan_id: id, drive_file_id: `drv-${n}`, nama: `${n}.pdf`, mime: 'application/pdf', ukuran: 1, kategori, ...lain });

test('simpan kegiatan: dilengkapi, divalidasi, hak hapus', async () => {
  const db = await siapkan();
  const k = await buat(db);
  assert.deepEqual([k.jumlah_peserta, k.asal_peserta, k.panitia, k.surat.map((s) => s.nomor_surat)],
    [25, 'UPT Bandara', [{ id: 'ani', nama: 'ANI' }], ['1/UJI']]);
  await ditolak(sebagai(db, 'ani', 'kegiatan_save', { ...DASAR, nama: ' ' }), 'VALIDATION');
  await ditolak(sebagai(db, 'ani', 'kegiatan_save', { ...DASAR, jenis: 'Aneh' }), 'VALIDATION');
  await ditolak(sebagai(db, 'ani', 'kegiatan_save', { ...DASAR, jumlah_peserta: 'banyak' }), 'VALIDATION');
  await ditolak(sebagai(db, 'ani', 'kegiatan_save', { ...DASAR, surat_ids: ['tidak-ada'] }), 'VALIDATION');
  await ditolak(sebagai(db, 'budi', 'kegiatan_delete', { id: k.id }), 'FORBIDDEN');
  await sebagai(db, 'admin', 'kegiatan_delete', { id: k.id });
  assert.equal((await sebagai(db, 'budi', 'kegiatan_list')).items.length, 0);
});

test('file kegiatan berjenis: izin, catat oleh server, jenis asing jadi Lainnya, hapus', async () => {
  const db = await siapkan();
  const k = await buat(db);
  const izin = await sebagai(db, 'budi', 'kegiatan_izinunggah', { kegiatan_id: k.id });
  assert.deepEqual([izin.oleh, izin.tahun, izin.nama], ['budi', '2026', 'Diklat Instruktur']);
  await ditolak(berkasSebagaiPengguna(db, k.id), '42501');
  await berkas(db, k.id, 1, 'Daftar Hadir');
  const { file } = await berkas(db, k.id, 2, 'Sembarang');
  assert.equal(file.kategori, 'Lainnya');
  const detail = (await sebagai(db, 'budi', 'kegiatan_detail', { id: k.id })).item;
  assert.deepEqual(detail.files.map((f) => f.kategori), ['Daftar Hadir', 'Lainnya']);
  await ditolak(sebagai(db, 'budi', 'kegiatan_deletefile', { id: k.id, file_id: detail.files[0].id }), 'FORBIDDEN');
  await sebagai(db, 'ani', 'kegiatan_deletefile', { id: k.id, file_id: detail.files[0].id });
  assert.equal((await sebagai(db, 'ani', 'kegiatan_detail', { id: k.id })).item.files.length, 1);
});
const berkasSebagaiPengguna = (db, id) => sebagai(db, 'budi', 'kegiatan_catatfile', { oleh: 'budi', kegiatan_id: id, drive_file_id: 'x' });

test('file kegiatan yang hidup tidak diarsipkan; kegiatan terhapus melepas filenya', async () => {
  const db = await siapkan();
  const k = await buat(db);
  await berkas(db, k.id, 1, 'Dokumentasi');
  assert.deepEqual((await server(db, 'berkas_tugas')).arsip, []);
  await sebagai(db, 'ani', 'kegiatan_delete', { id: k.id });
  assert.deepEqual((await server(db, 'berkas_tugas')).arsip, [{ drive_file_id: 'drv-1' }]);
});

test('arsip gabungan: file surat dan file kegiatan berjenis, terbaru dulu; kegiatan terhapus tidak ikut', async () => {
  const db = await siapkan();
  const k = await buat(db);
  await berkas(db, k.id, 1, 'Tanda Terima');
  const { items } = await sebagai(db, 'budi', 'arsip_list');
  assert.deepEqual(items.map((i) => [i.sumber, i.sub, i.tahun, i.induk, i.tautan]), [
    ['Surat Masuk', '', 2026, '1/UJI - Undangan', '/persuratan/s-1'],
    ['Kegiatan', 'Tanda Terima', 2026, 'Diklat Instruktur', `/kegiatan/${k.id}`]]);
  await sebagai(db, 'ani', 'kegiatan_delete', { id: k.id });
  assert.deepEqual((await sebagai(db, 'budi', 'arsip_list')).items.map((i) => i.sumber), ['Surat Masuk']);
});

test('agenda penugasan: hanya yang ditugaskan melihat di tugas dan boleh menandai selesai', async () => {
  const db = await siapkan();
  const a = (await sebagai(db, 'admin', 'agenda_save', { judul: 'Ambil dana', jenis: 'Penugasan', tanggal_mulai: '2026-12-15', peserta_ids: ['budi'] })).item;
  assert.equal((await sebagai(db, 'ani', 'agenda_tugas')).items.length, 0);
  assert.deepEqual((await sebagai(db, 'budi', 'agenda_tugas')).items.map((i) => [i.judul, i.selesai, i.terlambat]), [['Ambil dana', false, false]]);
  await ditolak(sebagai(db, 'ani', 'agenda_selesai', { id: a.id, selesai: true }), 'FORBIDDEN');
  assert.equal((await sebagai(db, 'budi', 'agenda_selesai', { id: a.id, selesai: true })).selesai, true);
  assert.deepEqual((await sebagai(db, 'budi', 'agenda_detail', { id: a.id })).item.selesai_ids, ['budi']);
  assert.equal((await sebagai(db, 'budi', 'agenda_selesai', { id: a.id, selesai: false })).selesai, false);
  // Agenda tetap terlihat semua orang di daftar agenda.
  assert.equal((await sebagai(db, 'ani', 'agenda_list', { bulan: '2026-12' })).items.length, 1);
});

test('pencarian dan data terhapus mengenal kegiatan', async () => {
  const db = await siapkan();
  const k = await buat(db);
  assert.deepEqual((await sebagai(db, 'budi', 'cari_list', { q: 'instruktur' })).items.map((i) => [i.jenis, i.tautan]), [['Kegiatan', `/kegiatan/${k.id}`]]);
  await sebagai(db, 'ani', 'kegiatan_delete', { id: k.id });
  assert.equal((await sebagai(db, 'admin', 'sampah_list')).items[0].jenis, 'kegiatan');
  await sebagai(db, 'admin', 'sampah_pulihkan', { jenis: 'kegiatan', id: k.id });
  assert.equal((await sebagai(db, 'budi', 'kegiatan_list')).items.length, 1);
});
