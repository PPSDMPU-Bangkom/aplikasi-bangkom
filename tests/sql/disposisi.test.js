// Disposisi, tindak lanjut, komentar, dan Tugas Saya (dipindah dari backend/Disposisi.js).
import test, { before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, aturWaktu, panggil, bukaSesi } from '../bantu/pg.js';
import { muatBackendLama } from '../bantu/backendLama.js';

const orang = (id, lain = {}) => ({ id, nama: id, email: `${id}@example.test`, role: 'anggota', aktif: true, ...lain });
const ADMIN = orang('admin', { role: 'admin' });
const BUDI = orang('budi');
const CITRA = orang('citra');
const NONAKTIF = orang('dewi', { aktif: false });
const galat = (kode, pesan) => (e) => e.kode === kode && (!pesan || e.pesan === pesan);

let db;
const sebagai = (u, fungsi, payload) => panggil(db, fungsi, payload, { email: u.email, sesi: `s-${u.id}` });
const surat = (id, lain = {}) => ({ id, jenis: 'masuk', nomor_surat: id, perihal: `Perihal ${id}`, ...lain });
const disposisi = (id, status, lain = {}) => ({ id, surat_id: 's1', penerima_id: CITRA.id, status, created_by: BUDI.id, ...lain });

async function siapkan(tabel = {}) {
  await isi(db, { tabel: {
    anggota: [ADMIN, BUDI, CITRA, NONAKTIF], log_aktivitas: [], surat: [surat('s1')], surat_file: [], disposisi: [],
    tindak_lanjut: [], komentar: [], ...tabel
  } });
  for (const u of [ADMIN, BUDI, CITRA]) await bukaSesi(db, u.email, `s-${u.id}`);
}
const ambil = async (sql) => (await db.query(sql)).rows;

before(async () => { db = await bukaDb(); });
beforeEach(async () => { await aturWaktu(db, '2026-12-07T09:00:00+07:00'); });

test('membuat disposisi: satu per penerima, tanda terlaksana manual dibersihkan', async () => {
  await siapkan({ surat: [surat('s1', { terlaksana_manual: true, terlaksana_by: 'budi', terlaksana_at: '2026-12-01T00:00:00+07:00' })] });
  const { items } = await sebagai(BUDI, 'disposisi_create',
    { surat_id: 's1', penerima_ids: ['citra', ' citra ', '', 'admin'], instruksi: ' Segera ', deadline: '2026-12-10' });
  assert.deepEqual(items.map((d) => [d.penerima_nama, d.instruksi, d.status, d.selesai_at, d.created_by_nama]),
    [['citra', 'Segera', 'belum_dikerjakan', '', 'budi'], ['admin', 'Segera', 'belum_dikerjakan', '', 'budi']]);
  assert.deepEqual(await ambil("select terlaksana_manual m, terlaksana_by b, terlaksana_at a from bk.surat"), [{ m: false, b: '', a: null }]);
  const detail = await sebagai(ADMIN, 'surat_detail', { id: 's1' });
  assert.deepEqual(detail.surat.penerima_nama, ['citra', 'admin']);
  assert.deepEqual(detail.riwayat.map((r) => r.ringkasan), ['Mendisposisikan ke citra (Segera)', 'Mendisposisikan ke admin (Segera)']);
});

test('isian disposisi yang salah ditolak', async () => {
  await siapkan();
  const dasar = { surat_id: 's1', penerima_ids: ['citra'], instruksi: 'x' };
  for (const [ubahan, pesan] of [
    [{ surat_id: '' }, 'ID dokumen wajib diisi.'],
    [{ penerima_ids: [] }, 'Pilih minimal satu penerima disposisi.'],
    [{ penerima_ids: ['  '] }, 'Pilih minimal satu penerima disposisi.'],
    [{ instruksi: '' }, 'Instruksi disposisi wajib diisi.'],
    [{ deadline: 'besok' }, 'Format deadline harus YYYY-MM-DD.'],
    [{ penerima_ids: ['dewi'] }, 'Ada penerima disposisi yang tidak valid atau sudah nonaktif.'],
    [{ penerima_ids: ['tidak-ada'] }, 'Ada penerima disposisi yang tidak valid atau sudah nonaktif.']
  ]) {
    await assert.rejects(sebagai(BUDI, 'disposisi_create', { ...dasar, ...ubahan }), galat('VALIDATION', pesan), pesan);
  }
  await assert.rejects(sebagai(BUDI, 'disposisi_create', { ...dasar, surat_id: 'x' }), galat('NOT_FOUND'));
  assert.deepEqual(await ambil('select count(*)::int n from bk.disposisi'), [{ n: 0 }]);
});

test('hanya penerima yang boleh menandai Selesai atau membuka kembali', async () => {
  await siapkan({ disposisi: [disposisi('d1', 'belum_dikerjakan')] });
  const ubah = (u, status) => sebagai(u, 'disposisi_updatestatus', { id: 'd1', status });
  assert.equal((await ubah(BUDI, 'proses')).item.status, 'proses');
  await assert.rejects(ubah(BUDI, 'selesai'), galat('FORBIDDEN'));
  await assert.rejects(ubah(ADMIN, 'selesai'), galat('FORBIDDEN'));
  const selesai = (await ubah(CITRA, 'selesai')).item;
  assert.deepEqual([selesai.status, selesai.selesai_at], ['selesai', '2026-12-07T09:00:00+07:00']);
  await assert.rejects(ubah(BUDI, 'proses'), galat('FORBIDDEN'));
  await assert.rejects(ubah(ADMIN, 'proses'), galat('FORBIDDEN'));
  const dibuka = (await ubah(CITRA, 'proses')).item;
  assert.deepEqual([dibuka.status, dibuka.selesai_at], ['proses', '']);
  await assert.rejects(ubah(CITRA, 'aneh'), galat('VALIDATION', 'Status disposisi tidak valid.'));
  // Bentuk jawaban sama dengan backend lama: seluruh kolom sheet sebagai teks.
  assert.deepEqual(Object.keys(dibuka).sort(), [...muatBackendLama({}).skema.Disposisi].sort());
  assert.ok(Object.values(dibuka).every((v) => typeof v === 'string'));
});

test('ubah/hapus disposisi: hanya pembuat atau admin, dan belum Selesai', async () => {
  await siapkan({ disposisi: [disposisi('d1', 'proses'), disposisi('d2', 'selesai')] });
  await assert.rejects(sebagai(CITRA, 'disposisi_delete', { id: 'd1' }), galat('FORBIDDEN'));
  await assert.rejects(sebagai(CITRA, 'disposisi_update', { id: 'd1', instruksi: 'x' }), galat('FORBIDDEN'));
  await assert.rejects(sebagai(ADMIN, 'disposisi_delete', { id: 'd2' }), galat('VALIDATION'));
  const ubah = await sebagai(ADMIN, 'disposisi_update', { id: 'd1', instruksi: 'Baru', deadline: '2026-12-09' });
  assert.deepEqual([ubah.item.instruksi, ubah.item.deadline, ubah.item.updated_by], ['Baru', '2026-12-09', 'admin']);
  assert.deepEqual(await sebagai(BUDI, 'disposisi_delete', { id: 'd1' }), { deleted: true, id: 'd1' });
  await assert.rejects(sebagai(BUDI, 'disposisi_delete', { id: 'd1' }), galat('NOT_FOUND', 'Disposisi tidak ditemukan.'));
});

test('laporan tindak lanjut dan komentar: dibuat, lalu hanya pembuat atau admin yang menghapus', async () => {
  await siapkan({ surat: [surat('s1'), surat('k9', { jenis: 'keluar' })], disposisi: [disposisi('d1', 'proses')] });
  await assert.rejects(sebagai(BUDI, 'tindaklanjut_create', { surat_id: 's1' }), galat('VALIDATION'));
  await assert.rejects(sebagai(BUDI, 'tindaklanjut_create', { surat_id: 's1', isi: 'x', disposisi_id: 'lain' }), galat('VALIDATION'));
  await assert.rejects(sebagai(BUDI, 'tindaklanjut_create', { surat_id: 's1', surat_balasan_id: 's1' }), galat('VALIDATION'));
  const tl = (await sebagai(BUDI, 'tindaklanjut_create', { surat_id: 's1', disposisi_id: 'd1', has_files: true })).item;
  assert.deepEqual([tl.files, tl.disposisi_id, tl.created_by_nama], [[], 'd1', 'budi']);
  const balas = (await sebagai(CITRA, 'tindaklanjut_create', { surat_id: 's1', surat_balasan_id: 'k9' })).item;
  assert.equal(balas.disposisi_id, '');
  await assert.rejects(sebagai(BUDI, 'komentar_create', { surat_id: 's1', isi: '  ' }), galat('VALIDATION', 'Komentar tidak boleh kosong.'));
  const komentar = (await sebagai(BUDI, 'komentar_create', { surat_id: 's1', isi: '=SUM(A1)' })).item;
  assert.equal(komentar.isi, '=SUM(A1)'); // disimpan apa adanya

  await assert.rejects(sebagai(CITRA, 'tindaklanjut_delete', { id: tl.id }), galat('FORBIDDEN'));
  await assert.rejects(sebagai(CITRA, 'komentar_delete', { id: komentar.id }), galat('FORBIDDEN'));
  assert.deepEqual(await sebagai(BUDI, 'tindaklanjut_delete', { id: tl.id }), { deleted: true, id: tl.id, warning: '' });
  assert.equal((await sebagai(ADMIN, 'tindaklanjut_delete', { id: balas.id })).deleted, true);
  assert.deepEqual(await sebagai(ADMIN, 'komentar_delete', { id: komentar.id }), { deleted: true, id: komentar.id });
  assert.deepEqual(await ambil('select count(*)::int n, bool_and(deleted) d from bk.tindak_lanjut'), [{ n: 2, d: true }]);
  assert.deepEqual(await ambil("select count(*)::int n from bk.log_aktivitas where aksi = 'delete'"), [{ n: 3 }]);
});

test('tugas.list mengelompokkan terlambat, mendekati (<= 3 hari), aktif, dan selesai', async () => {
  const d = (id, status, deadline) => disposisi(id, status, { deadline });
  await siapkan({ disposisi: [
    d('lewat', 'proses', '2026-12-06'), d('hari-ini', 'belum_dikerjakan', '2026-12-07'), d('tiga', 'belum_dikerjakan', '2026-12-10'),
    d('empat', 'belum_dikerjakan', '2026-12-11'), d('tanpa', 'belum_dikerjakan', ''), d('beres', 'selesai', '2026-12-01')
  ] });
  const { items } = await sebagai(CITRA, 'tugas_list', {});
  assert.deepEqual(items.map((t) => [t.id, t.kelompok]), [
    ['beres', 'selesai'], ['lewat', 'terlambat'], ['hari-ini', 'mendekati'], ['tiga', 'mendekati'], ['empat', 'aktif'], ['tanpa', 'aktif']
  ]);
  assert.deepEqual((await sebagai(BUDI, 'tugas_list', {})).items, []);
});
