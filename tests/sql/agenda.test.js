// Agenda & notulen: validasi, hak hapus, tabrakan edit, file, pengingat H-1, dan cadangan.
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
    anggota: [orang('admin', { role: 'admin' }), orang('ani'), orang('budi'), orang('lama', { aktif: false })],
    surat: [{ id: 's-1', jenis: 'masuk', nomor_surat: '1/UJI', perihal: 'Undangan' }]
  } });
  for (const id of ['admin', 'ani', 'budi']) await bukaSesi(db, `${id}@example.test`, `s-${id}`);
  return db;
}

const DASAR = { judul: 'Rapat koordinasi', jenis: 'Rapat', tanggal_mulai: '2026-12-10', peserta_ids: ['ani', 'budi'] };
const buat = async (db, extra = {}, oleh = 'ani') => (await sebagai(db, oleh, 'agenda_save', { ...DASAR, ...extra })).item;

test('simpan: nilai dirapikan dan dilengkapi; isian salah ditolak', async () => {
  const db = await siapkan();
  const a = await buat(db, { judul: '  Rapat  ', jam_mulai: '09:00', surat_id: 's-1', luar_kantor: true, peserta_ids: ['budi', 'budi'] });
  assert.equal(a.judul, 'Rapat');
  assert.equal(a.tanggal_selesai, '2026-12-10');
  assert.deepEqual(a.peserta, [{ id: 'budi', nama: 'BUDI' }]);
  assert.deepEqual(a.surat, { id: 's-1', nomor_surat: '1/UJI', perihal: 'Undangan' });
  assert.equal(a.luar_kantor, true);

  for (const salah of [
    { judul: ' ' }, { judul: 'x'.repeat(201) }, { jenis: 'Pesta' }, { tanggal_mulai: '2026-02-30' }, { tanggal_mulai: '' },
    { tanggal_selesai: '2026-12-09' }, { jam_mulai: '24:00' }, { jam_mulai: '10:00', jam_selesai: '09:00' },
    { peserta_ids: ['lama'] }, { peserta_ids: ['hantu'] }, { peserta_ids: 'ani' }, { surat_id: 'hantu' }
  ]) {
    await ditolak(buat(db, salah), 'VALIDATION', JSON.stringify(salah));
  }
  await ditolak(sebagai(db, 'ani', 'agenda_save', { ...DASAR, id: 'hantu' }), 'NOT_FOUND');
});

test('ubah oleh anggota lain boleh; hapus hanya pembuat atau admin dan bersifat soft delete', async () => {
  const db = await siapkan();
  const a = await buat(db);
  assert.equal((await sebagai(db, 'budi', 'agenda_save', { ...DASAR, id: a.id, judul: 'Diubah' })).item.judul, 'Diubah');
  await ditolak(sebagai(db, 'budi', 'agenda_delete', { id: a.id }), 'FORBIDDEN');
  await sebagai(db, 'admin', 'agenda_delete', { id: a.id });
  await ditolak(sebagai(db, 'ani', 'agenda_detail', { id: a.id }), 'NOT_FOUND');
  assert.deepEqual((await sebagai(db, 'ani', 'agenda_list', { bulan: '2026-12' })).items, []);
  assert.equal((await db.query('select count(*)::int n from bk.agenda where deleted')).rows[0].n, 1);
});

test('daftar per bulan memuat kegiatan lintas bulan, urut tanggal lalu jam', async () => {
  const db = await siapkan();
  await buat(db, { judul: 'Sore', jam_mulai: '15:00' });
  await buat(db, { judul: 'Pagi', jam_mulai: '08:00' });
  await buat(db, { judul: 'Lintas', tanggal_mulai: '2026-11-30', tanggal_selesai: '2026-12-02' });
  const judul = async (bulan) => (await sebagai(db, 'budi', 'agenda_list', { bulan })).items.map((i) => i.judul);
  assert.deepEqual(await judul('2026-12'), ['Lintas', 'Pagi', 'Sore']);
  assert.deepEqual(await judul('2026-11'), ['Lintas']);
  assert.deepEqual(await judul(undefined), ['Lintas', 'Pagi', 'Sore'], 'tanpa isian = bulan ini');
  await ditolak(sebagai(db, 'budi', 'agenda_list', { bulan: '2026-13' }), 'VALIDATION');
});

test('notulen: tersimpan, dan perubahan di atas versi lama ditolak', async () => {
  const db = await siapkan();
  const a = await buat(db);
  const satu = (await sebagai(db, 'budi', 'agenda_simpannotulen', { id: a.id, isi: 'Hasil rapat', versi: '' })).item;
  assert.equal(satu.notulen, 'Hasil rapat');
  assert.equal(satu.notulen_oleh, 'BUDI');
  await aturWaktu(db, '2026-12-09T10:00:00+07:00');
  await ditolak(sebagai(db, 'ani', 'agenda_simpannotulen', { id: a.id, isi: 'Menimpa', versi: '' }), 'CONFLICT');
  const dua = (await sebagai(db, 'ani', 'agenda_simpannotulen', { id: a.id, isi: 'Revisi', versi: satu.notulen_versi })).item;
  assert.equal(dua.notulen, 'Revisi');
  await ditolak(sebagai(db, 'ani', 'agenda_simpannotulen', { id: a.id, isi: 'x'.repeat(20001), versi: dua.notulen_versi }), 'VALIDATION');
});

test('file notulen: izin, catat oleh server, hapus, lalu masuk daftar arsip', async () => {
  const db = await siapkan();
  const a = await buat(db);
  const izin = await sebagai(db, 'budi', 'agenda_izinunggah', { agenda_id: a.id });
  assert.deepEqual([izin.oleh, izin.tahun, izin.max_upload_mb > 0], ['budi', '2026', true]);

  const data = { oleh: 'budi', agenda_id: a.id, drive_file_id: 'drv-1', nama: 'foto.jpg', mime: 'image/jpeg', ukuran: 10 };
  await ditolak(sebagai(db, 'budi', 'agenda_catatfile', data), '42501');
  const { file } = await server(db, 'agenda_catatfile', data);
  assert.equal(file.nama, 'foto.jpg');
  const files = (await sebagai(db, 'ani', 'agenda_detail', { id: a.id })).item.files;
  assert.deepEqual(files.map((f) => f.drive_file_id), ['drv-1']);
  assert.deepEqual((await server(db, 'berkas_tugas')).arsip, []);

  const c = await buat(db, {}, 'admin');
  await server(db, 'agenda_catatfile', { ...data, oleh: 'admin', agenda_id: c.id, drive_file_id: 'drv-2' });
  const lain = (await sebagai(db, 'ani', 'agenda_detail', { id: c.id })).item.files[0];
  await ditolak(sebagai(db, 'budi', 'agenda_deletefile', { id: c.id, file_id: lain.id }), 'FORBIDDEN');

  await sebagai(db, 'budi', 'agenda_deletefile', { id: a.id, file_id: file.id });
  await sebagai(db, 'admin', 'agenda_delete', { id: c.id });
  assert.deepEqual((await server(db, 'berkas_tugas')).arsip.map((x) => x.drive_file_id).sort(), ['drv-1', 'drv-2']);
});

test('pengingat H-1 untuk peserta, bisa dimatikan di Profil', async () => {
  const db = await siapkan();
  await buat(db);
  await buat(db, { judul: 'Lusa', tanggal_mulai: '2026-12-11' });
  await sebagai(db, 'budi', 'profil_updateprefemail', { pref_email: { pengingat_agenda: false } });
  await server(db, 'email_pengingat');
  await server(db, 'email_pengingat');
  const { penerima } = await server(db, 'email_ambil', { batas: 10 });
  assert.deepEqual(penerima.map((p) => [p.user_id, p.items.map((i) => i.judul)]), [['ani', ['Besok: Rapat koordinasi']]]);
  assert.match(penerima[0].items[0].tautan, /^\/agenda\/.+/);
  assert.equal((await sebagai(db, 'budi', 'notifikasi_list')).belum_dibaca, 1);
});

test('cadangan memuat agenda dan bisa dipulihkan; anonim ditolak', async () => {
  const db = await siapkan();
  const a = await buat(db, { surat_id: 's-1' });
  await server(db, 'agenda_catatfile', { oleh: 'ani', agenda_id: a.id, drive_file_id: 'drv-9', nama: 'n.pdf', mime: 'application/pdf', ukuran: 1 });
  const cadangan = await server(db, 'cadangan_ambil');
  assert.equal(cadangan.tabel.agenda.length, 1);

  const baru = await bukaDb();
  const hasil = await server(baru, 'cadangan_pulihkan', cadangan);
  assert.equal(hasil.jumlah.agenda, 1);
  assert.deepEqual((await server(baru, 'cadangan_ambil')).tabel.agenda, cadangan.tabel.agenda);

  for (const f of ['agenda_list', 'agenda_save', 'agenda_izinunggah']) {
    await ditolak(panggil(db, f, {}, { peran: 'anon' }), '42501', f);
  }
});

// Isian persis yang dikirim tombol "Isi Dinas Luar" di halaman kegiatan (tanpa hari_minggu).
test('Dinas Luar dari agenda: rentang tanpa pilihan hari mengisi semua hari kerja', async () => {
  const db = await siapkan();
  const hasil = await sebagai(db, 'ani', 'absensi_save', {
    user_id: 'ani', status: 'Dinas Luar', keterangan: 'Agenda: Uji', tanggal_mulai: '2026-12-11', tanggal_selesai: '2026-12-14'
  });
  assert.deepEqual(hasil.items.map((i) => i.tanggal).sort(), ['2026-12-11', '2026-12-14']); // Sabtu-Minggu dilewati
});

test('dokumen kegiatan: jenis tersimpan, file lama dikira dari tipe, kegiatan terhapus tidak ikut', async () => {
  const db = await siapkan();
  const a = await buat(db);
  const b = await buat(db, { judul: 'Bimtek', tanggal_mulai: '2026-12-11' });
  const dasar = { oleh: 'ani', ukuran: 1 };
  await server(db, 'agenda_catatfile', { ...dasar, agenda_id: a.id, drive_file_id: 'd1', nama: 'hadir.pdf', mime: 'application/pdf', kategori: 'Daftar Hadir' });
  await server(db, 'agenda_catatfile', { ...dasar, agenda_id: a.id, drive_file_id: 'd2', nama: 'asal.pdf', mime: 'application/pdf', kategori: 'Sembarang' });
  await server(db, 'agenda_catatfile', { ...dasar, agenda_id: b.id, drive_file_id: 'd3', nama: 'foto.jpg', mime: 'image/jpeg' });
  const { items } = await sebagai(db, 'budi', 'dokumenkegiatan_list');
  assert.deepEqual(items.map((i) => [i.drive_file_id, i.kategori, i.judul, i.oleh_nama]),
    [['d3', 'Dokumentasi', 'Bimtek', 'ANI'], ['d1', 'Daftar Hadir', 'Rapat koordinasi', 'ANI'], ['d2', 'Lainnya', 'Rapat koordinasi', 'ANI']]);
  await sebagai(db, 'ani', 'agenda_delete', { id: b.id });
  assert.equal((await sebagai(db, 'budi', 'dokumenkegiatan_list')).items.length, 2);
});
