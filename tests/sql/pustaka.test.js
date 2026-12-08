// Bank dokumen, regulasi, kontak, pencarian, log, pemulihan, dan pengaturan admin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, panggil, bukaSesi, aturWaktu } from '../bantu/pg.js';

const orang = (id, extra = {}) => ({ id, nama: id.toUpperCase(), email: `${id}@example.test`, role: 'anggota', aktif: true, ...extra });
const sebagai = (db, id, fungsi, payload = {}) => panggil(db, fungsi, payload, { email: `${id}@example.test`, sesi: `s-${id}` });
const server = (db, fungsi, payload = {}) => panggil(db, fungsi, payload, { peran: 'service_role' });
const ditolak = (janji, kode, pesan) => assert.rejects(janji, (e) => e.kode === kode, pesan);

async function siapkan() {
  const db = await bukaDb();
  await aturWaktu(db, '2026-12-09T09:00:00+07:00');
  await isi(db, { tabel: {
    anggota: [orang('admin', { role: 'admin' }), orang('ani'), orang('budi')],
    surat: [{ id: 's-1', jenis: 'masuk', nomor_surat: '1/UJI', perihal: 'Undangan sertifikasi', tahun: 2026, created_by: 'ani' }],
    komentar: [{ id: 'k-1', surat_id: 's-1', isi: 'hai', created_by: 'ani' }],
    surat_file: [{ id: 'sf-1', surat_id: 's-1', drive_file_id: 'drv-s', nama: 'a.pdf', created_by: 'ani' }],
    berkas: [{ drive_file_id: 'drv-s', jenis: 'surat' }]
  } });
  for (const id of ['admin', 'ani', 'budi']) await bukaSesi(db, `${id}@example.test`, `s-${id}`);
  return db;
}

const simpan = async (db, modul, extra, oleh = 'ani') => (await sebagai(db, oleh, 'pustaka_save', { modul, ...extra })).item;

test('tiga modul: kolom sendiri tersimpan, isian salah ditolak', async () => {
  const db = await siapkan();
  const dok = await simpan(db, 'dokumen', { judul: ' Template ND ', kategori: 'Nota Dinas', data: { deskripsi: 'x', asing: 'dibuang' } });
  assert.deepEqual([dok.judul, dok.data], ['Template ND', { deskripsi: 'x' }]);
  await simpan(db, 'regulasi', { judul: 'SKKNI', kategori: 'SKKNI', data: { status: 'Diganti', diganti_oleh: 'KM 2', tahun: '2024' } });
  await simpan(db, 'kontak', { judul: 'Sari', kategori: 'UPT', data: { hp: '0812-3456-789', email: 'sari@example.test' } });

  for (const [modul, salah] of [
    ['lain', {}], ['dokumen', { judul: ' ' }], ['dokumen', { kategori: 'Hantu' }], ['dokumen', { data: { deskripsi: 5 } }],
    ['regulasi', { kategori: 'SKKNI', data: { status: 'Hilang' } }], ['regulasi', { kategori: 'SKKNI', data: { status: 'Berlaku', tahun: '24' } }],
    ['kontak', { kategori: 'UPT', data: { email: 'bukan' } }], ['kontak', { kategori: 'UPT', data: { hp: 'abc' } }]
  ]) {
    await ditolak(simpan(db, modul, { judul: 'J', kategori: 'Nota Dinas', ...salah }), 'VALIDATION', `${modul} ${JSON.stringify(salah)}`);
  }
  const daftar = await sebagai(db, 'budi', 'pustaka_list', { modul: 'dokumen' });
  assert.equal(daftar.items.length, 1);
  assert.ok(daftar.kategori.includes('Paparan'));
  await ditolak(sebagai(db, 'budi', 'pustaka_delete', { id: dok.id }), 'FORBIDDEN');
});

test('versi file menumpuk; hapus file dan hapus data masuk arsip', async () => {
  const db = await siapkan();
  const dok = await simpan(db, 'dokumen', { judul: 'Form', kategori: 'Formulir', data: {} });
  const izin = await sebagai(db, 'budi', 'pustaka_izinunggah', { pustaka_id: dok.id });
  assert.deepEqual([izin.oleh, izin.folder, izin.subfolder], ['budi', 'Bank Dokumen & Template', 'Formulir']);
  const catat = (n) => server(db, 'pustaka_catatfile', { oleh: 'budi', pustaka_id: dok.id, drive_file_id: `drv-${n}`, nama: `${n}.pdf`, mime: 'application/pdf', ukuran: 1 });
  await catat(1);
  const { file } = await catat(2);
  const [item] = (await sebagai(db, 'ani', 'pustaka_list', { modul: 'dokumen' })).items;
  assert.deepEqual(item.files.map((f) => f.nama), ['1.pdf', '2.pdf']);
  await sebagai(db, 'budi', 'pustaka_deletefile', { id: dok.id, file_id: file.id });
  assert.deepEqual((await server(db, 'berkas_tugas')).arsip.map((x) => x.drive_file_id), ['drv-2']);

  const kontak = await simpan(db, 'kontak', { judul: 'K', kategori: 'LSP', data: {} });
  await ditolak(sebagai(db, 'ani', 'pustaka_izinunggah', { pustaka_id: kontak.id }), 'VALIDATION');
});

test('pencarian lintas modul', async () => {
  const db = await siapkan();
  await simpan(db, 'regulasi', { judul: 'Pedoman sertifikasi', kategori: 'Pedoman BNSP', data: { status: 'Berlaku' } });
  await sebagai(db, 'ani', 'agenda_save', { judul: 'Rapat Sertifikasi', jenis: 'Rapat', tanggal_mulai: '2026-12-10' });
  const { items } = await sebagai(db, 'budi', 'cari_list', { q: 'SERTIFIKASI' });
  assert.deepEqual(items.map((i) => i.jenis).sort(), ['Agenda', 'Regulasi', 'Surat']);
  assert.ok(items.find((i) => i.jenis === 'Surat').tautan === '/persuratan/s-1');
  assert.deepEqual((await sebagai(db, 'budi', 'cari_list', { q: '%' + '_' })).items, []);
  await ditolak(sebagai(db, 'budi', 'cari_list', { q: 'a' }), 'VALIDATION');
});

test('admin memulihkan surat beserta anaknya; file arsip diminta kembali', async () => {
  const db = await siapkan();
  await sebagai(db, 'ani', 'surat_delete', { id: 's-1' });
  await server(db, 'berkas_tandai_arsip', { ids: ['drv-s'], asal: { 'drv-s': 'folder-masuk' } });
  await ditolak(sebagai(db, 'ani', 'sampah_list'), 'FORBIDDEN');
  const { items } = await sebagai(db, 'admin', 'sampah_list');
  assert.deepEqual(items.map((i) => [i.jenis, i.id]), [['surat', 's-1']]);

  await aturWaktu(db, '2026-12-10T09:00:00+07:00');
  await sebagai(db, 'admin', 'sampah_pulihkan', { jenis: 'surat', id: 's-1' });
  const detail = await sebagai(db, 'ani', 'surat_detail', { id: 's-1' });
  assert.equal(detail.komentar.length, 1);
  assert.equal(detail.files.length, 1);
  assert.deepEqual((await server(db, 'berkas_tugas')).kembali, [{ drive_file_id: 'drv-s', folder_asal: 'folder-masuk' }]);
  await server(db, 'berkas_tandai_arsip', { kembali: ['drv-s'] });
  assert.deepEqual((await server(db, 'berkas_tugas')).kembali, []);
  await ditolak(sebagai(db, 'admin', 'sampah_pulihkan', { jenis: 'surat', id: 's-1' }), 'NOT_FOUND');
});

test('log aktivitas hanya admin; pengaturan kategori dan ukuran file', async () => {
  const db = await siapkan();
  await simpan(db, 'dokumen', { judul: 'Paparan A', kategori: 'Paparan', data: {} });
  await ditolak(sebagai(db, 'ani', 'log_list'), 'FORBIDDEN');
  const log = await sebagai(db, 'admin', 'log_list', { halaman: 1 });
  assert.equal(log.items[0].nama, 'ANI');
  assert.equal(log.items[0].ringkasan, 'Menambah dokumen: Paparan A');
  assert.equal(log.ada_lagi, false);

  await ditolak(sebagai(db, 'ani', 'pengaturanumum_list'), 'FORBIDDEN');
  const kategori = { dokumen: ['Satu', 'Dua'], regulasi: ['Lainnya'], kontak: ['Lainnya'] };
  await sebagai(db, 'admin', 'pengaturanumum_save', { max_upload_mb: 10, kategori });
  await sebagai(db, 'admin', 'pengaturanumum_save', { max_upload_mb: 12, kategori });
  const atur = await sebagai(db, 'admin', 'pengaturanumum_list');
  assert.deepEqual([atur.max_upload_mb, atur.kategori.dokumen], [12, ['Satu', 'Dua']]);
  // Data lama dengan kategori yang sudah dibuang tetap bisa disimpan ulang.
  const [lama] = (await sebagai(db, 'ani', 'pustaka_list', { modul: 'dokumen' })).items;
  await simpan(db, 'dokumen', { id: lama.id, judul: 'Paparan B', kategori: 'Paparan', data: {} });
  for (const salah of [{ max_upload_mb: 100, kategori }, { max_upload_mb: 5, kategori: { ...kategori, dokumen: [] } }]) {
    await ditolak(sebagai(db, 'admin', 'pengaturanumum_save', salah), 'VALIDATION');
  }
});

test('cadangan memuat pustaka dan bisa dipulihkan', async () => {
  const db = await siapkan();
  await simpan(db, 'kontak', { judul: 'K', kategori: 'LSP', data: { jabatan: 'Ketua' } });
  const cadangan = await server(db, 'cadangan_ambil');
  assert.equal(cadangan.tabel.pustaka.length, 1);
  const baru = await bukaDb();
  assert.equal((await server(baru, 'cadangan_pulihkan', cadangan)).jumlah.pustaka, 1);
});
