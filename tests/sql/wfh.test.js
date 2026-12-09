// Laporan WFH: data diri, penandatangan, isi laporan, foto absensi, dan bahan PDF.
import test, { before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, aturWaktu, panggil, bukaSesi } from '../bantu/pg.js';

const orang = (id, lain = {}) => ({ id, nama: id, email: `${id}@example.test`, role: 'anggota', aktif: true, ...lain });
const ADMIN = orang('admin', { role: 'admin' });
const BUDI = orang('budi');
const CITRA = orang('citra');
const galat = (kode, pesan) => (e) => e.kode === kode && (!pesan || e.pesan === pesan);
const JUMAT = '2026-12-11';

let db;
const sebagai = (u, fungsi, payload) => panggil(db, fungsi, payload, { email: u.email, sesi: `s-${u.id}` });
const server = (fungsi, payload) => panggil(db, fungsi, payload, { peran: 'service_role' });
const ambil = async (sql, nilai) => (await db.query(sql, nilai)).rows;
const laporan = { uraian: 'Revisi dokumen', hasil: 'Dokumen selesai direvisi', keterangan: '' };
const foto = (id, slot, lain = {}) => server('wfh_catatfile', {
  oleh: 'budi', absensi_id: id, slot, drive_file_id: `f-${slot}`, nama: `${slot}.jpg`, mime: 'image/jpeg', ukuran: 10, ...lain });

async function siapkan(tabel = {}) {
  await isi(db, { tabel: {
    anggota: [ADMIN, BUDI, CITRA], pengaturan: [], surat: [], surat_file: [], disposisi: [], komentar: [],
    tindak_lanjut: [], absensi: [], log_aktivitas: [], berkas: [], ...tabel
  } });
  for (const u of [ADMIN, BUDI, CITRA]) await bukaSesi(db, u.email, `s-${u.id}`);
}

before(async () => { db = await bukaDb(); });
beforeEach(async () => { await aturWaktu(db, '2026-12-07T09:00:00+07:00'); await siapkan(); });

test('mengisi laporan di tanggal kosong mencatat WFH otomatis; mengisi lagi memperbarui', async () => {
  const { item } = await sebagai(BUDI, 'wfh_save', { tanggal: JUMAT, ...laporan });
  assert.equal(item.status, 'WFH');
  assert.deepEqual(item.laporan, { ...laporan, pagi: null, sore: null });
  await sebagai(BUDI, 'wfh_save', { tanggal: JUMAT, ...laporan, hasil: 'Hasil baru' });
  const baris = await ambil("select laporan->>'hasil' h from bk.absensi where user_id = 'budi' and not deleted");
  assert.deepEqual(baris, [{ h: 'Hasil baru' }]);
});

test('laporan ditolak: bukan hari kerja, status lain, kosong, kepanjangan, milik orang lain', async () => {
  await assert.rejects(sebagai(BUDI, 'wfh_save', { tanggal: '2026-12-12', ...laporan }), galat('VALIDATION', 'Laporan WFH hanya untuk hari kerja (bukan akhir pekan atau tanggal merah).'));
  await assert.rejects(sebagai(BUDI, 'wfh_save', { tanggal: JUMAT, ...laporan, uraian: ' ' }), galat('VALIDATION', 'Uraian kegiatan wajib diisi.'));
  await assert.rejects(sebagai(BUDI, 'wfh_save', { tanggal: JUMAT, ...laporan, hasil: 'x'.repeat(501) }), galat('VALIDATION'));
  await assert.rejects(sebagai(BUDI, 'wfh_save', { tanggal: JUMAT, user_id: 'citra', ...laporan }), galat('FORBIDDEN'));
  await sebagai(BUDI, 'absensi_save', { tanggal: JUMAT, status: 'Sakit' });
  await assert.rejects(sebagai(BUDI, 'wfh_save', { tanggal: JUMAT, ...laporan }),
    galat('VALIDATION', 'Tanggal ini tercatat Sakit, bukan WFH. Ubah dulu statusnya di tab Rencana Saya.'));
  // Admin boleh mengisi atas nama anggota.
  const { item } = await sebagai(ADMIN, 'wfh_save', { tanggal: '2026-12-10', user_id: 'citra', ...laporan });
  assert.equal(item.user_id, 'citra');
});

test('laporan hanya terlihat pemilik dan admin di daftar absensi', async () => {
  await sebagai(BUDI, 'wfh_save', { tanggal: JUMAT, ...laporan });
  const lihat = async (u) => (await sebagai(u, 'absensi_list', { bulan: '2026-12' })).items[0].laporan;
  assert.equal((await lihat(BUDI)).uraian, 'Revisi dokumen');
  assert.equal((await lihat(ADMIN)).uraian, 'Revisi dokumen');
  assert.equal(await lihat(CITRA), undefined);
});

test('data diri: simpan sendiri, admin boleh, orang lain ditolak, NIP harus angka', async () => {
  const profil = { nip: '199001012020121001', pangkat_gol: 'III/a', jabatan: 'Analis', bagian: 'Pelatihan', subbagian: 'Kompetensi' };
  assert.deepEqual((await sebagai(BUDI, 'wfh_data', {})).profil, { nip: '', status: 'PNS', pangkat_gol: '', jabatan: '', bagian: '', subbagian: '' });
  assert.equal((await sebagai(BUDI, 'wfh_profil_simpan', profil)).profil.jabatan, 'Analis');
  assert.equal((await sebagai(ADMIN, 'wfh_data', { user_id: 'budi' })).profil.nip, profil.nip);
  await sebagai(ADMIN, 'wfh_profil_simpan', { user_id: 'citra', ...profil, status: 'PPPK' });
  await assert.rejects(sebagai(CITRA, 'wfh_data', { user_id: 'budi' }), galat('FORBIDDEN'));
  await assert.rejects(sebagai(CITRA, 'wfh_profil_simpan', { user_id: 'budi', ...profil }), galat('FORBIDDEN'));
  await assert.rejects(sebagai(BUDI, 'wfh_profil_simpan', { ...profil, nip: '12ab' }), galat('VALIDATION', 'NIP hanya boleh berisi angka.'));
});

test('penandatangan: hanya admin yang mengubah, bawaan jabatan terisi', async () => {
  assert.equal((await sebagai(BUDI, 'wfh_data', {})).penandatangan.koordinator.jabatan, 'Ketua Tim / Koordinator');
  await assert.rejects(sebagai(BUDI, 'wfh_penandatangan_simpan', { koordinator_nama: 'X' }), galat('FORBIDDEN'));
  const { penandatangan } = await sebagai(ADMIN, 'wfh_penandatangan_simpan', { koordinator_nama: 'Kora', koordinator_nip: '1 2', atasan_nama: 'Atas', atasan_nip: '3', atasan_jabatan: '' });
  assert.deepEqual([penandatangan.koordinator.nama, penandatangan.atasan.nama, penandatangan.atasan.jabatan], ['Kora', 'Atas', 'Atasan Langsung']);
  await assert.rejects(sebagai(ADMIN, 'wfh_penandatangan_simpan', { koordinator_nip: 'abc' }), galat('VALIDATION'));
});

test('foto: izin, catat, ganti, hapus; file masih dipakai tidak diarsipkan, yang terlepas diarsipkan', async () => {
  const { item } = await sebagai(BUDI, 'wfh_save', { tanggal: JUMAT, ...laporan });
  const id = item.id;
  assert.equal((await sebagai(BUDI, 'wfh_izinunggah', { absensi_id: id, slot: 'pagi' })).pemilik_email, 'budi@example.test');
  await assert.rejects(sebagai(BUDI, 'wfh_izinunggah', { absensi_id: id, slot: 'siang' }), galat('VALIDATION'));
  await assert.rejects(sebagai(CITRA, 'wfh_izinunggah', { absensi_id: id, slot: 'pagi' }), galat('FORBIDDEN'));
  await foto(id, 'pagi'); await foto(id, 'sore');
  assert.deepEqual((await server('berkas_tugas', {})).arsip, []);
  const lihat = (await sebagai(BUDI, 'absensi_list', { bulan: '2026-12' })).items[0].laporan;
  assert.deepEqual([lihat.pagi.drive_file_id, lihat.sore.nama], ['f-pagi', 'sore.jpg']);
  // Pemirsa foto: pemilik dan admin saja.
  const akses = (await server('drive_akses', {})).bukti.find((b) => b.drive_file_id === 'f-pagi');
  assert.deepEqual(akses.pemirsa, ['admin@example.test', 'budi@example.test']);
  // Foto diganti: yang lama terlepas.
  await foto(id, 'pagi', { drive_file_id: 'f-pagi2' });
  assert.deepEqual((await server('berkas_tugas', {})).arsip.map((b) => b.drive_file_id), ['f-pagi']);
  await sebagai(BUDI, 'wfh_deletefoto', { id, slot: 'sore' });
  await sebagai(BUDI, 'wfh_delete', { id });
  assert.deepEqual((await server('berkas_tugas', {})).arsip.map((b) => b.drive_file_id).sort(), ['f-pagi', 'f-pagi2', 'f-sore']);
  // Status WFH-nya tetap ada, laporannya kosong.
  assert.equal((await sebagai(BUDI, 'absensi_list', { bulan: '2026-12' })).items[0].laporan, undefined);
});

test('bahan PDF: wajib data diri dan penandatangan; kiri diganti atasan bila pegawai = koordinator', async () => {
  await sebagai(BUDI, 'wfh_save', { tanggal: JUMAT, ...laporan });
  await sebagai(BUDI, 'wfh_save', { tanggal: '2026-12-04', ...laporan, uraian: 'Minggu lalu' });
  await assert.rejects(sebagai(BUDI, 'wfh_pdfdata', { bulan: '2026-12' }), galat('VALIDATION', 'Lengkapi dulu NIP dan jabatan di "Data Diri Laporan".'));
  await sebagai(BUDI, 'wfh_profil_simpan', { nip: '111', jabatan: 'Analis', pangkat_gol: 'III/a' });
  await assert.rejects(sebagai(BUDI, 'wfh_pdfdata', { bulan: '2026-12' }), galat('VALIDATION', 'Admin belum mengisi penandatangan laporan WFH (Pengaturan Absensi).'));
  await sebagai(ADMIN, 'wfh_penandatangan_simpan', { koordinator_nama: 'Kora', koordinator_nip: '222', atasan_nama: 'Atas', atasan_nip: '333' });

  const bulan = await sebagai(BUDI, 'wfh_pdfdata', { bulan: '2026-12' });
  assert.deepEqual(bulan.items.map((x) => x.tanggal), ['2026-12-04', JUMAT]);
  assert.deepEqual([bulan.pegawai.nama, bulan.pegawai.nip, bulan.kiri.nama], ['budi', '111', 'Kora']);
  assert.equal((await sebagai(BUDI, 'wfh_pdfdata', { tanggal: JUMAT })).items.length, 1);
  await assert.rejects(sebagai(BUDI, 'wfh_pdfdata', { bulan: '2026-11' }), galat('NOT_FOUND', 'Belum ada laporan WFH pada periode itu.'));
  await assert.rejects(sebagai(CITRA, 'wfh_pdfdata', { user_id: 'budi', bulan: '2026-12' }), galat('FORBIDDEN'));

  await sebagai(BUDI, 'wfh_profil_simpan', { nip: '222', jabatan: 'Koordinator' });
  assert.equal((await sebagai(BUDI, 'wfh_pdfdata', { bulan: '2026-12' })).kiri.nama, 'Atas');
});
