// Notifikasi di dalam aplikasi: siapa diberi tahu, dan hanya pemiliknya yang bisa membaca.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, panggil, bukaSesi } from '../bantu/pg.js';

const orang = (id, extra = {}) => ({ id, nama: id.toUpperCase(), email: `${id}@example.test`, role: 'anggota', aktif: true, ...extra });
const sebagai = (db, id, fungsi, payload = {}) => panggil(db, fungsi, payload, { email: `${id}@example.test`, sesi: `s-${id}` });
const daftar = (db, id) => sebagai(db, id, 'notifikasi_list');

async function siapkan() {
  const db = await bukaDb();
  await isi(db, { tabel: {
    anggota: ['ani', 'budi', 'citra', 'dodi'].map((id) => orang(id)),
    surat: [{ id: 's-1', jenis: 'masuk', nomor_surat: '1/UJI', perihal: 'Undangan rapat', created_by: 'ani' }],
    // Data yang masuk lewat impor/pemulihan bukan kejadian baru.
    komentar: [{ id: 'k-lama', surat_id: 's-1', isi: 'lama', created_by: 'budi' }]
  } });
  for (const id of ['ani', 'budi', 'citra', 'dodi']) await bukaSesi(db, `${id}@example.test`, `s-${id}`);
  return db;
}

test('impor data lama tidak membuat notifikasi', async () => {
  const db = await siapkan();
  assert.deepEqual(await daftar(db, 'ani'), { items: [], belum_dibaca: 0 });
});

test('disposisi, komentar, dan laporan memberi tahu orang yang berkepentingan, bukan pelakunya', async () => {
  const db = await siapkan();
  const jenis = async (id) => (await daftar(db, id)).items.map((n) => n.jenis);

  const d = await sebagai(db, 'budi', 'disposisi_create', { surat_id: 's-1', penerima_ids: ['budi', 'citra'], instruksi: 'Hadiri' });
  assert.deepEqual(await jenis('citra'), ['disposisi_baru']);
  assert.deepEqual(await jenis('budi'), [], 'disposisi ke diri sendiri tidak perlu diberitahukan');

  const [n] = (await daftar(db, 'citra')).items;
  assert.equal(n.judul, 'Disposisi baru: Undangan rapat');
  assert.equal(n.pesan, 'BUDI: Hadiri');
  assert.equal(n.tautan, '/persuratan/s-1');
  assert.equal(n.dibaca, false);

  await sebagai(db, 'citra', 'komentar_create', { surat_id: 's-1', isi: 'Siap' });
  assert.deepEqual(await jenis('ani'), ['komentar_baru'], 'pencatat surat');
  assert.deepEqual(await jenis('budi'), ['komentar_baru'], 'penerima disposisi');
  assert.deepEqual(await jenis('citra'), ['disposisi_baru']);
  assert.deepEqual(await jenis('dodi'), []);

  const untukCitra = d.items.find((x) => x.penerima_id === 'citra').id;
  await sebagai(db, 'dodi', 'tindaklanjut_create', { surat_id: 's-1', disposisi_id: untukCitra, isi: 'Sudah' });
  assert.deepEqual(await jenis('citra'), ['laporan_baru', 'disposisi_baru'], 'terbaru di atas');
  assert.equal((await jenis('budi'))[0], 'laporan_baru', 'pembuat disposisi');
});

test('akun nonaktif tidak diberi tahu', async () => {
  const db = await siapkan();
  await db.query("update bk.anggota set aktif = false where id = 'ani'");
  await sebagai(db, 'budi', 'komentar_create', { surat_id: 's-1', isi: 'Halo' });
  const { rows } = await db.query('select count(*)::int as n from bk.notifikasi');
  assert.equal(rows[0].n, 0);
});

test('tandai dibaca hanya berlaku untuk milik sendiri', async () => {
  const db = await siapkan();
  await sebagai(db, 'budi', 'komentar_create', { surat_id: 's-1', isi: 'satu' });
  await sebagai(db, 'budi', 'komentar_create', { surat_id: 's-1', isi: 'dua' });
  const { items: [pertama] } = await daftar(db, 'ani');

  await assert.rejects(sebagai(db, 'citra', 'notifikasi_baca', { id: pertama.id }), (e) => e.kode === 'NOT_FOUND');
  assert.deepEqual(await sebagai(db, 'ani', 'notifikasi_baca', { id: pertama.id }), { belum_dibaca: 1 });
  assert.deepEqual(await sebagai(db, 'ani', 'notifikasi_bacasemua'), { belum_dibaca: 0 });
  assert.equal((await daftar(db, 'ani')).belum_dibaca, 0);
});

test('tanpa login tidak bisa memanggil', async () => {
  const db = await siapkan();
  for (const f of ['notifikasi_list', 'notifikasi_baca', 'notifikasi_bacasemua']) {
    await assert.rejects(panggil(db, f, {}, { peran: 'anon' }), (e) => e.kode === '42501', f);
  }
});
