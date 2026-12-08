// Catatan file Drive: izin unggah, pencatatan, daftar arsip, dan siapa boleh membuka bukti.
import test, { before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, aturWaktu, panggil, bukaSesi } from '../bantu/pg.js';

const orang = (id, lain = {}) => ({ id, nama: id, email: `${id}@example.test`, role: 'anggota', aktif: true, ...lain });
const ADMIN = orang('admin', { role: 'admin' });
const BUDI = orang('budi');
const CITRA = orang('citra');
const NONAKTIF = orang('nona', { role: 'admin', aktif: false });
const HAPUS = orang('hapus', { deleted: true });
const SEMUA = [ADMIN, BUDI, CITRA, NONAKTIF, HAPUS];
const SURAT = { id: 's1', jenis: 'masuk', nomor_surat: '01', no_agenda: 'A-1', tahun: 2026, tanggal_surat: '2026-11-30', tanggal_terima_kirim: '2026-12-01', created_by: 'budi' };
const absen = (id, user_id, tanggal, lain = {}) => ({ id, user_id, tanggal, status: 'Sakit', ...lain });
const galat = (kode, pesan) => (e) => e.kode === kode && (!pesan || e.pesan === pesan);

let db;
const sebagai = (u, fungsi, payload) => panggil(db, fungsi, payload, { email: u.email, sesi: `s-${u.id}` });
const server = (fungsi, payload) => panggil(db, fungsi, payload, { peran: 'service_role' });
const ambil = async (sql, nilai) => (await db.query(sql, nilai)).rows;
const arsip = async () => (await server('berkas_tugas', {})).arsip.map((b) => b.drive_file_id).sort();
const catat = (aksi, drive_file_id, lain, oleh = 'budi') =>
  server('berkas_catat', { aksi, oleh, drive_file_id, nama: `${drive_file_id}.pdf`, mime: 'application/pdf', ukuran: 10, ...lain });

async function siapkan(tabel = {}) {
  await isi(db, { tabel: {
    anggota: SEMUA, pengaturan: [], surat: [SURAT], surat_file: [], disposisi: [], komentar: [],
    tindak_lanjut: [{ id: 'tl1', surat_id: 's1', isi: 'Laporan', created_by: 'budi' }],
    absensi: [absen('a1', 'budi', '2026-12-08'), absen('a2', 'budi', '2026-12-09'), absen('a3', 'citra', '2026-12-08')],
    log_aktivitas: [], berkas: [], ...tabel
  } });
  for (const u of [ADMIN, BUDI, CITRA]) await bukaSesi(db, u.email, `s-${u.id}`);
}

before(async () => { db = await bukaDb(); });
beforeEach(async () => { await aturWaktu(db, '2026-12-07T09:00:00+07:00'); });

test('izin unggah surat: anggota aktif boleh, surat terhapus ditolak NOT_FOUND', async () => {
  await siapkan({ surat: [SURAT, { id: 's2', jenis: 'masuk', deleted: true }] });
  assert.deepEqual(await sebagai(CITRA, 'berkas_izin', { aksi: 'surat.uploadFile', surat_id: 's1' }), {
    oleh: 'citra', max_upload_mb: 20,
    surat: { id: 's1', jenis: 'masuk', nomor_surat: '01', no_agenda: 'A-1', tahun: '2026', tanggal_surat: '2026-11-30', tanggal_terima_kirim: '2026-12-01' }
  });
  await assert.rejects(sebagai(CITRA, 'berkas_izin', { aksi: 'surat.uploadFile', surat_id: 's2' }), galat('NOT_FOUND', 'Dokumen tidak ditemukan.'));
  await assert.rejects(sebagai(CITRA, 'berkas_izin', { aksi: 'surat.uploadFile' }), galat('VALIDATION', 'ID dokumen wajib diisi.'));
  const izin = await sebagai(CITRA, 'berkas_izin', { aksi: 'tindaklanjut.uploadFile', tindak_lanjut_id: 'tl1' });
  assert.deepEqual([izin.tindak_lanjut, izin.surat.id], [{ id: 'tl1', surat_id: 's1' }, 's1']);
  await assert.rejects(sebagai(CITRA, 'berkas_izin', { aksi: 'tindaklanjut.uploadFile', tindak_lanjut_id: 'x' }),
    galat('NOT_FOUND', 'Laporan tindak lanjut tidak ditemukan.'));
  await assert.rejects(sebagai(CITRA, 'berkas_izin', { aksi: 'apa.saja' }), galat('VALIDATION'));
});

test('izin unggah bukti: hanya pemilik atau admin', async () => {
  await siapkan();
  const minta = (u, absensi_ids) => sebagai(u, 'berkas_izin', { aksi: 'absensi.uploadBukti', absensi_ids });
  await assert.rejects(minta(BUDI, ['a3']), galat('FORBIDDEN', 'Anda tidak berhak mengunggah bukti pada absensi anggota lain.'));
  await assert.rejects(minta(ADMIN, ['a1', 'a3']), galat('VALIDATION', 'Satu bukti hanya dapat ditautkan ke absensi satu anggota.'));
  await assert.rejects(minta(BUDI, ['a1', 'zz']), galat('NOT_FOUND', 'Data absensi tidak ditemukan.'));
  await assert.rejects(minta(BUDI, []), galat('VALIDATION', 'ID absensi wajib diisi untuk mengunggah bukti.'));
  const harapan = { oleh: 'budi', max_upload_mb: 20, pemilik_email: 'budi@example.test', pemilik_nama: 'budi', tahun: '2026', admin_emails: ['admin@example.test'] };
  assert.deepEqual(await minta(BUDI, ['a1', 'a2', 'a1']), harapan);
  assert.deepEqual(await minta(ADMIN, ['a1']), { ...harapan, oleh: 'admin' });
});

test('izin sinkron akses hanya untuk admin', async () => {
  await siapkan();
  assert.deepEqual(await sebagai(ADMIN, 'berkas_izin', { aksi: 'drive.sinkronAkses' }), { oleh: 'admin' });
  await assert.rejects(sebagai(BUDI, 'berkas_izin', { aksi: 'drive.sinkronAkses' }), galat('FORBIDDEN'));
});

test('catat lampiran surat muncul di surat.detail dan terdaftar di berkas', async () => {
  await siapkan();
  const { file } = await catat('surat.uploadFile', 'drv-1', { surat_id: 's1' });
  assert.deepEqual({ ...file, id: '' }, {
    id: '', surat_id: 's1', drive_file_id: 'drv-1', nama: 'drv-1.pdf', mime: 'application/pdf', ukuran: 10,
    created_at: '2026-12-07T09:00:00+07:00', created_by: 'budi', created_by_nama: 'budi'
  });
  const detail = await sebagai(BUDI, 'surat_detail', { id: 's1' });
  assert.ok(JSON.stringify(detail).includes('drv-1'));
  assert.deepEqual(await ambil('select drive_file_id, jenis, diarsip_at from bk.berkas'), [{ drive_file_id: 'drv-1', jenis: 'surat', diarsip_at: null }]);

  const tl = await catat('tindaklanjut.uploadFile', 'drv-2', { tindak_lanjut_id: 'tl1' });
  await catat('tindaklanjut.uploadFile', 'drv-3', { tindak_lanjut_id: 'tl1' });
  assert.deepEqual(Object.keys(tl.file).sort(), ['drive_file_id', 'id', 'mime', 'nama', 'ukuran']);
  const [{ file_ids }] = await ambil("select file_ids from bk.tindak_lanjut where id = 'tl1'");
  assert.deepEqual(file_ids.map((f) => f.drive_file_id), ['drv-2', 'drv-3']);
  const log = await ambil("select aksi, entitas, detail from bk.log_aktivitas order by urut");
  assert.deepEqual([log[0].aksi, log[0].entitas, JSON.parse(log[0].detail)], ['upload', 'SuratFile', { surat_id: 's1', nama: 'drv-1.pdf' }]);
  assert.deepEqual([log[1].entitas, JSON.parse(log[1].detail)], ['TindakLanjut', { surat_id: 's1', nama: 'drv-2.pdf' }]);
});

test('catat bukti mengisi semua baris rentang; bukti lama yang tergantikan masuk daftar arsip', async () => {
  await siapkan();
  assert.deepEqual(await catat('absensi.uploadBukti', 'drv-lama', { absensi_ids: ['a1', 'a2'] }), {
    bukti: { drive_file_id: 'drv-lama', nama: 'drv-lama.pdf', mime: 'application/pdf', ukuran: 10 }, warning: ''
  });
  await catat('absensi.uploadBukti', 'drv-baru', { absensi_ids: ['a1', 'a2'] });
  assert.deepEqual(await ambil('select id, bukti_file_id, updated_by from bk.absensi order by id'), [
    { id: 'a1', bukti_file_id: 'drv-baru', updated_by: 'budi' }, { id: 'a2', bukti_file_id: 'drv-baru', updated_by: 'budi' },
    { id: 'a3', bukti_file_id: '', updated_by: '' }
  ]);
  assert.deepEqual(await arsip(), ['drv-lama']);
  const [log] = await ambil("select aksi, entitas_id, detail from bk.log_aktivitas order by urut desc limit 1");
  assert.deepEqual([log.aksi, log.entitas_id, JSON.parse(log.detail)],
    ['upload_bukti', 'a1', { target_user_id: 'budi', oleh_admin: false, absensi_ids: ['a1', 'a2'], nama: 'drv-baru.pdf' }]);
});

test('catat ke data yang sudah dihapus ditolak NOT_FOUND dan tidak meninggalkan berkas', async () => {
  await siapkan({ surat: [{ ...SURAT, deleted: true }], tindak_lanjut: [{ id: 'tl1', surat_id: 's1', deleted: true }],
    absensi: [absen('a1', 'budi', '2026-12-08'), absen('a2', 'budi', '2026-12-09', { deleted: true })] });
  await assert.rejects(catat('surat.uploadFile', 'x1', { surat_id: 's1' }), galat('NOT_FOUND'));
  await assert.rejects(catat('tindaklanjut.uploadFile', 'x2', { tindak_lanjut_id: 'tl1' }), galat('NOT_FOUND'));
  await assert.rejects(catat('absensi.uploadBukti', 'x3', { absensi_ids: ['a1', 'a2'] }), galat('NOT_FOUND'));
  // Pengunggah dinonaktifkan di tengah jalan, atau mencatat ke milik orang lain.
  await assert.rejects(catat('absensi.uploadBukti', 'x4', { absensi_ids: ['a1'] }, 'nona'), galat('UNAUTHORIZED'));
  await assert.rejects(catat('absensi.uploadBukti', 'x5', { absensi_ids: ['a1'] }, 'citra'), galat('FORBIDDEN'));
  assert.deepEqual(await ambil('select * from bk.berkas'), []);
  assert.deepEqual(await ambil("select bukti_file_id from bk.absensi where id = 'a1'"), [{ bukti_file_id: '' }]);
});

test('daftar arsip: lampiran terhapus, surat terhapus, laporan terhapus, bukti dihapus; yang masih dipakai tidak', async () => {
  await siapkan({ surat: [SURAT, { ...SURAT, id: 's2', nomor_surat: '02' }] });
  const { file } = await catat('surat.uploadFile', 'lampiran', { surat_id: 's1' });
  await catat('surat.uploadFile', 'di-surat-2', { surat_id: 's2' });
  await catat('tindaklanjut.uploadFile', 'laporan', { tindak_lanjut_id: 'tl1' });
  await catat('absensi.uploadBukti', 'bukti', { absensi_ids: ['a1'] });
  assert.deepEqual(await arsip(), []);
  await sebagai(BUDI, 'surat_deletefile', { id: file.id });
  assert.deepEqual(await arsip(), ['lampiran']);
  await sebagai(BUDI, 'tindaklanjut_delete', { id: 'tl1' });
  await sebagai(BUDI, 'surat_delete', { id: 's2' });
  await sebagai(BUDI, 'absensi_deletebukti', { id: 'a1' });
  assert.deepEqual(await arsip(), ['bukti', 'di-surat-2', 'lampiran', 'laporan']);
});

test('bukti yang dipakai dua baris baru masuk daftar arsip setelah keduanya hilang', async () => {
  await siapkan();
  await catat('absensi.uploadBukti', 'bersama', { absensi_ids: ['a1', 'a2'] });
  await sebagai(BUDI, 'absensi_delete', { id: 'a1' });
  assert.deepEqual(await arsip(), []);
  await sebagai(BUDI, 'absensi_delete', { id: 'a2' });
  assert.deepEqual(await arsip(), ['bersama']);
});

test('tandai arsip mengeluarkan berkas dari daftar', async () => {
  await siapkan({ berkas: [{ drive_file_id: 'yatim', jenis: 'surat' }] });
  assert.deepEqual(await arsip(), ['yatim']);
  assert.deepEqual(await server('berkas_tandai_arsip', { ids: ['yatim', 'tidak-ada'] }), { jumlah: 1 });
  assert.deepEqual(await arsip(), []);
  assert.deepEqual(await server('berkas_tandai_arsip', {}), { jumlah: 0 });
});

test('drive_akses: pemirsa bukti = pemilik aktif + admin aktif; anggota terhapus tidak muncul', async () => {
  await siapkan({ absensi: [
    absen('a1', 'budi', '2026-12-08', { bukti_file_id: 'drv-budi' }),
    absen('a2', 'nona', '2026-12-08', { bukti_file_id: 'drv-nona' }),
    absen('a3', 'citra', '2026-12-08', { bukti_file_id: 'drv-hapus', deleted: true })
  ], berkas: ['drv-budi', 'drv-nona', 'drv-hapus'].map((drive_file_id) => ({ drive_file_id, jenis: 'bukti' })) });
  const akses = await server('drive_akses', {});
  assert.deepEqual(akses.anggota.map((a) => a.email).sort(), ['admin', 'budi', 'citra', 'nona'].map((n) => `${n}@example.test`));
  assert.deepEqual(akses.anggota.find((a) => a.email === 'nona@example.test'), { email: 'nona@example.test', role: 'admin', aktif: false });
  assert.deepEqual(akses.bukti.sort((a, b) => a.drive_file_id.localeCompare(b.drive_file_id)), [
    { drive_file_id: 'drv-budi', pemirsa: ['admin@example.test', 'budi@example.test'] },
    { drive_file_id: 'drv-nona', pemirsa: ['admin@example.test'] }
  ]);
});

test('isi_berkas mendaftarkan file lama dan menandai yang induknya sudah terhapus', async () => {
  await siapkan({
    surat_file: [{ id: 'f1', surat_id: 's1', drive_file_id: 'pakai' }, { id: 'f2', surat_id: 's1', drive_file_id: 'buang', deleted: true }],
    tindak_lanjut: [{ id: 'tl1', surat_id: 's1', file_ids: [{ drive_file_id: 'lap' }] }],
    absensi: [absen('a1', 'budi', '2026-12-08', { bukti_file_id: 'bkt' })]
  });
  await db.query('select bk.isi_berkas()');
  await db.query('select bk.isi_berkas()');
  assert.deepEqual(await ambil('select drive_file_id, jenis, diarsip_at is not null diarsip from bk.berkas order by drive_file_id collate "C"'), [
    { drive_file_id: 'bkt', jenis: 'bukti', diarsip: false }, { drive_file_id: 'buang', jenis: 'surat', diarsip: true },
    { drive_file_id: 'lap', jenis: 'tindak_lanjut', diarsip: false }, { drive_file_id: 'pakai', jenis: 'surat', diarsip: false }
  ]);
});

test('anggota tidak bisa memanggil berkas_catat', async () => {
  await siapkan();
  for (const fungsi of ['berkas_catat', 'berkas_tugas', 'berkas_tandai_arsip', 'drive_akses']) {
    await assert.rejects(sebagai(ADMIN, fungsi, {}), (e) => e.kode === '42501', fungsi);
  }
});
