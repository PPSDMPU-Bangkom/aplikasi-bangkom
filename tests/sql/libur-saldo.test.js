// Hari libur, saldo cuti, dan pengaturan absensi (dipindah dari backend/Absensi.js).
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
const cuti = (user, tanggal, jenis = 'Tahunan') => ({ id: `${user}-${tanggal}`, user_id: user, tanggal, status: 'Cuti', jenis_cuti: jenis });
const saldo = (user, tahun, awal, lain = {}) => ({ id: `${user}-${tahun}`, user_id: user, tahun, saldo_awal: awal, sisa_tahun_lalu: 0, ...lain });

let db;
const sebagai = (u, fungsi, payload) => panggil(db, fungsi, payload, { email: u.email, sesi: `s-${u.id}` });
const ambil = async (sql, nilai) => (await db.query(sql, nilai)).rows;

async function siapkan(tabel = {}) {
  await isi(db, { tabel: {
    anggota: [ADMIN, BUDI, CITRA], pengaturan: [], hari_libur: LIBUR, saldo_cuti: [], absensi: [], log_aktivitas: [], ...tabel
  } });
  for (const u of [ADMIN, BUDI, CITRA]) await bukaSesi(db, u.email, `s-${u.id}`);
}

before(async () => { db = await bukaDb(); });
beforeEach(async () => { await aturWaktu(db, '2026-12-07T09:00:00+07:00'); });

// Harus tes pertama: memeriksa isi bawaan sebelum tes lain mengganti tabelnya.
test('28 hari libur awal diisi hanya saat tabel benar-benar kosong', async () => {
  const jumlah = async () => (await ambil('select count(*)::int n from bk.hari_libur'))[0].n;
  assert.equal(await jumlah(), 28);
  await db.query('select bk.isi_libur_awal()');
  assert.equal(await jumlah(), 28);
  await db.query('update bk.hari_libur set deleted = true');
  await db.query('select bk.isi_libur_awal()');
  assert.equal(await jumlah(), 28); // baris terhapus tetap dihitung "sudah ada"
  await db.query('delete from bk.hari_libur');
  await db.query('select bk.isi_libur_awal()');
  assert.equal(await jumlah(), 28);
});

test('hari kerja melewati Sabtu, Minggu, libur nasional, dan cuti bersama', async () => {
  await siapkan();
  const kerja = async (t) => (await ambil('select bk.hari_kerja($1::date) k', [t]))[0].k;
  const hasil = [];
  for (const t of ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28']) hasil.push(await kerja(t));
  assert.deepEqual(hasil, [true, false, false, false, false, true]);
});

test('hanya Cuti Tahunan di hari kerja yang memotong; cuti bersama mengikuti pengaturan', async () => {
  await siapkan({
    saldo_cuti: [saldo('budi', 2026, 10)],
    absensi: [cuti('budi', '2026-12-21'), cuti('budi', '2026-12-22'), cuti('budi', '2026-12-23', 'Alasan Penting'),
      cuti('budi', '2026-12-25'), cuti('budi', '2026-12-26')]
  });
  const lihat = async () => (await sebagai(BUDI, 'saldocuti_list', { tahun: 2026 })).items[0];
  let s = await lihat();
  assert.deepEqual([s.terpakai_cuti, s.potong_cuti_bersama, s.terpakai, s.sisa], [2, 0, 2, 8]);
  await sebagai(ADMIN, 'pengaturan_updateabsensi', { cuti_bersama_potong_saldo: true, sisa_cuti_maks: 6, saldo_cuti_tahunan_default: 12 });
  s = await lihat();
  assert.deepEqual([s.terpakai_cuti, s.potong_cuti_bersama, s.terpakai, s.sisa], [2, 1, 3, 7]);
});

test('sisa 2026 dibawa ke 2027 maksimal 6, bisa dikoreksi admin lalu dikembalikan otomatis', async () => {
  await siapkan({
    saldo_cuti: [saldo('budi', 2026, 10), saldo('citra', 2026, 4)],
    absensi: [cuti('budi', '2026-12-21'), cuti('budi', '2026-12-22'), cuti('citra', '2026-12-21')]
  });
  const { items } = await sebagai(ADMIN, 'saldocuti_list', { tahun: 2027 });
  const per = Object.fromEntries(items.map((i) => [i.user_id, i]));
  assert.deepEqual([per.budi.saldo_awal, per.budi.sisa_tahun_lalu, per.budi.total_hak, per.budi.sumber], [12, 6, 18, 'otomatis']);
  assert.deepEqual([per.citra.saldo_awal, per.citra.sisa_tahun_lalu, per.citra.total_hak], [12, 3, 15]);
  assert.deepEqual([per.budi.sisa_tahun_sebelumnya, per.budi.otomatis_sisa_tahun_lalu, per.budi.tahun_sebelumnya_belum_diatur], [8, 6, false]);
  assert.deepEqual([per.admin.sumber, per.admin.belum_diatur], ['otomatis', true]);

  const koreksi = (await sebagai(ADMIN, 'saldocuti_save', { user_id: 'budi', tahun: 2027, saldo_awal: 12, sisa_tahun_lalu: 5 })).item;
  assert.deepEqual([koreksi.total_hak, koreksi.sumber, koreksi.user_nama], [17, 'manual', 'budi']);
  const kembali = (await sebagai(ADMIN, 'saldocuti_save', { user_id: 'budi', tahun: 2027, reset_otomatis: true })).item;
  assert.deepEqual([kembali.total_hak, kembali.sumber, kembali.record_id], [18, 'otomatis', '']);
  // Setelah di-reset, koreksi baru boleh dibuat lagi untuk tahun yang sama.
  assert.equal((await sebagai(ADMIN, 'saldocuti_save', { user_id: 'budi', tahun: 2027, saldo_awal: '11' })).item.total_hak, 11);
  assert.deepEqual((await ambil("select aksi from bk.log_aktivitas where entitas = 'SaldoCuti' order by urut")).map((r) => r.aksi),
    ['create', 'reset', 'create']);
});

test('angka sisa 2026 sudah mencakup cuti sampai hari pengisiannya', async () => {
  await siapkan({ absensi: [cuti('budi', '2026-12-01'), cuti('budi', '2026-12-07'), cuti('budi', '2026-12-08')] });
  const s = (await sebagai(ADMIN, 'saldocuti_save', { user_id: 'budi', tahun: 2026, saldo_awal: 5, sisa_tahun_lalu: 9 })).item;
  assert.deepEqual([s.terpakai, s.sisa, s.sisa_tahun_lalu], [1, 4, 0]);
  const milik = await sebagai(BUDI, 'saldocuti_list', {});
  assert.deepEqual([milik.tahun, milik.items.length, milik.items[0].sisa], [2026, 1, 4]);
});

test('isian saldo cuti yang salah ditolak', async () => {
  await siapkan();
  const simpan = (payload) => sebagai(ADMIN, 'saldocuti_save', { user_id: 'budi', tahun: 2027, saldo_awal: 12, ...payload });
  await assert.rejects(simpan({ user_id: ' ' }), galat('VALIDATION', 'ID anggota wajib diisi.'));
  await assert.rejects(simpan({ tahun: 1999 }), galat('VALIDATION', 'Tahun tidak valid.'));
  await assert.rejects(simpan({ saldo_awal: 'banyak' }), galat('VALIDATION', 'Nilai saldo harus berupa angka antara 0 sampai 100.'));
  await assert.rejects(simpan({ saldo_awal: undefined }), galat('VALIDATION'));
  await assert.rejects(simpan({ sisa_tahun_lalu: 101 }), galat('VALIDATION', 'Sisa tahun lalu harus berupa angka antara 0 sampai 100.'));
  await assert.rejects(simpan({ tahun: 2026, reset_otomatis: true }), galat('VALIDATION', 'Tahun 2026 diisi langsung sebagai sisa cuti per hari ini.'));
  await assert.rejects(simpan({ user_id: 'tidak-ada' }), galat('NOT_FOUND', 'Anggota tidak ditemukan.'));
  await assert.rejects(sebagai(ADMIN, 'saldocuti_list', { tahun: 'x' }), galat('VALIDATION', 'Tahun saldo cuti tidak valid.'));
  assert.deepEqual(await ambil('select count(*)::int n from bk.saldo_cuti'), [{ n: 0 }]);
});

test('hari libur: tambah, ubah, tanggal ganda ditolak, hapus', async () => {
  await siapkan();
  const baru = (await sebagai(ADMIN, 'harilibur_save', { tanggal: '2026-12-31', nama: ' Cuti Akhir Tahun ', jenis: 'cuti_bersama' })).item;
  assert.deepEqual([baru.tanggal, baru.nama, baru.jenis], ['2026-12-31', 'Cuti Akhir Tahun', 'cuti_bersama']);
  await assert.rejects(sebagai(ADMIN, 'harilibur_save', { tanggal: '2026-12-25', nama: 'X' }),
    galat('VALIDATION', 'Tanggal 2026-12-25 sudah terdaftar sebagai "Natal".'));
  await assert.rejects(sebagai(ADMIN, 'harilibur_save', { tanggal: '2026-02-30', nama: 'X' }), galat('VALIDATION'));
  await assert.rejects(sebagai(ADMIN, 'harilibur_save', { tanggal: '2026-12-30', nama: ' ' }), galat('VALIDATION', 'Nama hari libur wajib diisi.'));
  await assert.rejects(sebagai(ADMIN, 'harilibur_save', { tanggal: '2026-12-30', nama: 'X', jenis: 'aneh' }), galat('VALIDATION'));
  await assert.rejects(sebagai(ADMIN, 'harilibur_save', { id: 'x', tanggal: '2026-12-30', nama: 'X' }), galat('NOT_FOUND'));
  const ubah = (await sebagai(ADMIN, 'harilibur_save', { id: baru.id, tanggal: '2026-12-31', nama: 'Akhir Tahun' })).item;
  assert.deepEqual([ubah.id, ubah.nama, ubah.jenis], [baru.id, 'Akhir Tahun', 'libur']);
  assert.deepEqual(await sebagai(ADMIN, 'harilibur_delete', { id: baru.id }), { deleted: true, id: baru.id });
  await assert.rejects(sebagai(ADMIN, 'harilibur_delete', { id: baru.id }), galat('NOT_FOUND', 'Data hari libur tidak ditemukan.'));
  await assert.rejects(sebagai(BUDI, 'harilibur_delete', { id: 'hl1' }), galat('FORBIDDEN'));
  const { items } = await sebagai(BUDI, 'harilibur_list', { tahun: 2026 });
  assert.deepEqual(items.map((h) => h.id), ['hl1', 'hl2']);
});

test('pengaturan absensi: batas angka dijaga dan nilai tersimpan satu baris per kunci', async () => {
  await siapkan();
  const ubah = (p) => sebagai(ADMIN, 'pengaturan_updateabsensi', { sisa_cuti_maks: 6, saldo_cuti_tahunan_default: 12, ...p });
  await assert.rejects(ubah({ sisa_cuti_maks: 31 }), galat('VALIDATION', 'Batas maksimal sisa cuti dibawa harus antara 0 sampai 30 hari.'));
  await assert.rejects(ubah({ saldo_cuti_tahunan_default: -1 }), galat('VALIDATION', 'Jatah cuti tahunan default harus antara 0 sampai 60 hari.'));
  await assert.rejects(ubah({ sisa_cuti_maks: undefined }), galat('VALIDATION'));
  const { pengaturan } = await ubah({ sisa_cuti_maks: '3', saldo_cuti_tahunan_default: 14, cuti_bersama_potong_saldo: true });
  assert.deepEqual(pengaturan, { saldo_cuti_tahunan_default: 14, sisa_cuti_maks: 3, cuti_bersama_potong_saldo: true, max_upload_mb: 20 });
  assert.deepEqual(await ambil("select nilai from bk.pengaturan where kunci = 'sisa_cuti_maks' and not deleted"), [{ nilai: '3' }]);
  await assert.rejects(sebagai(BUDI, 'pengaturan_updateabsensi', {}), galat('FORBIDDEN'));
});
