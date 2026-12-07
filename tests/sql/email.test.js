// Antrean email: preferensi, pengingat tenggat, sekali kirim, dan pengaturan di Profil.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, panggil, bukaSesi, aturWaktu } from '../bantu/pg.js';

const orang = (id, extra = {}) => ({ id, nama: id.toUpperCase(), email: `${id}@example.test`, role: 'anggota', aktif: true, ...extra });
const sebagai = (db, id, fungsi, payload = {}) => panggil(db, fungsi, payload, { email: `${id}@example.test`, sesi: `s-${id}` });
const server = (db, fungsi, payload = {}) => panggil(db, fungsi, payload, { peran: 'service_role' });
const ambil = async (db, batas = 50) => (await server(db, 'email_ambil', { batas })).penerima;
const ringkas = (penerima) => Object.fromEntries(penerima.map((p) => [p.user_id, p.items.map((i) => i.judul)]));
const status = async (db) => (await db.query('select email, count(*)::int n from bk.notifikasi group by email order by email')).rows;

async function siapkan(tambahan = {}) {
  const db = await bukaDb();
  await aturWaktu(db, '2026-12-09T09:00:00+07:00'); // Rabu
  await isi(db, { tabel: {
    anggota: [orang('ani'), orang('budi'), orang('citra', { pref_email: { disposisi_baru: false, komentar_baru: false } })],
    surat: [{ id: 's-1', jenis: 'masuk', nomor_surat: '1/UJI', perihal: 'Rapat', created_by: 'ani' }],
    ...tambahan
  } });
  for (const id of ['ani', 'budi', 'citra']) await bukaSesi(db, `${id}@example.test`, `s-${id}`);
  return db;
}

test('antrean: satu paket per penerima, hormati preferensi, tidak pernah diambil dua kali', async () => {
  const db = await siapkan();
  await sebagai(db, 'ani', 'disposisi_create', { surat_id: 's-1', penerima_ids: ['budi', 'citra'], instruksi: 'Hadiri' });
  await sebagai(db, 'ani', 'komentar_create', { surat_id: 's-1', isi: 'Catatan' });

  const penerima = await ambil(db);
  assert.deepEqual(ringkas(penerima), { budi: ['Disposisi baru: Rapat', 'Komentar baru: Rapat'] });
  assert.equal(penerima[0].email, 'budi@example.test');
  assert.equal(penerima[0].nama, 'BUDI');
  assert.deepEqual(Object.keys(penerima[0].items[0]).sort(), ['id', 'judul', 'pesan', 'tautan']);
  assert.deepEqual(await ambil(db), [], 'yang sedang dikirim tidak diambil lagi');
  assert.equal((await sebagai(db, 'citra', 'notifikasi_list')).belum_dibaca, 2, 'di aplikasi tetap muncul');

  const [a, b] = penerima[0].items.map((i) => i.id);
  await server(db, 'email_lapor', { terkirim: [a], gagal: [b] });
  assert.deepEqual(await status(db), [{ email: 'gagal', n: 1 }, { email: 'lewati', n: 2 }, { email: 'terkirim', n: 1 }]);
  assert.deepEqual(await ambil(db), [], 'gagal tidak dicoba ulang otomatis');
});

test('batas membatasi jumlah penerima; sisanya menunggu; yang basi tidak dikirim', async () => {
  const db = await siapkan();
  await sebagai(db, 'budi', 'komentar_create', { surat_id: 's-1', isi: 'x' }); // untuk ani
  await sebagai(db, 'ani', 'disposisi_create', { surat_id: 's-1', penerima_ids: ['budi'], instruksi: 'y' });

  assert.deepEqual(Object.keys(ringkas(await ambil(db, 0))), []);
  assert.deepEqual(Object.keys(ringkas(await ambil(db, 1))), ['ani']);
  await aturWaktu(db, '2026-12-13T09:00:00+07:00');
  assert.deepEqual(await ambil(db), [], 'lebih dari 3 hari: dilewati');
});

test('pengingat: H-3, H-1, hari pertama terlambat, lalu tiap Senin; sekali sehari', async () => {
  const d = (id, deadline, extra = {}) => ({ id, surat_id: 's-1', penerima_id: 'budi', instruksi: id, status: 'proses', deadline, ...extra });
  const db = await siapkan({ disposisi: [
    d('h3', '2026-12-12'), d('h2', '2026-12-11'), d('h1', '2026-12-10'), d('h0', '2026-12-09'),
    d('telat1', '2026-12-08'), d('telatlama', '2026-12-01'), d('beres', '2026-12-10', { status: 'selesai' }),
    d('hapus', '2026-12-10', { deleted: true })
  ] });

  await server(db, 'email_pengingat');
  await server(db, 'email_pengingat');
  const [budi] = await ambil(db);
  assert.deepEqual(budi.items.map((i) => [i.pesan, i.judul]).sort(), [
    ['h1', 'Tenggat besok: Rapat'],
    ['h3', 'Tenggat 3 hari lagi: Rapat'],
    ['telat1', 'Terlambat 1 hari: Rapat']
  ]);
  assert.equal(budi.items[0].tautan, '/persuratan/s-1');

  await aturWaktu(db, '2026-12-14T07:00:00+07:00'); // Senin
  await server(db, 'email_pengingat');
  const [senin] = await ambil(db);
  assert.ok(senin.items.some((i) => i.pesan === 'telatlama' && i.judul === 'Terlambat 13 hari: Rapat'));
});

test('profil: tiap anggota mengatur email sendiri; kunci lain tidak ikut berubah', async () => {
  const db = await siapkan();
  const hasil = await sebagai(db, 'citra', 'profil_updateprefemail', { pref_email: { disposisi_baru: true, pengingat_deadline: false } });
  assert.deepEqual(hasil.user.pref_email, { disposisi_baru: true, pengingat_deadline: false, komentar_baru: false });
  for (const pref_email of [undefined, {}, { disposisi_baru: 'ya' }, { role: true }, []]) {
    await assert.rejects(sebagai(db, 'budi', 'profil_updateprefemail', { pref_email }), (e) => e.kode === 'VALIDATION', JSON.stringify(pref_email));
  }
});

test('fungsi antrean hanya untuk server', async () => {
  const db = await siapkan();
  for (const f of ['email_pengingat', 'email_ambil', 'email_lapor']) {
    await assert.rejects(sebagai(db, 'ani', f), (e) => e.kode === '42501', f);
    await assert.rejects(panggil(db, f, {}, { peran: 'anon' }), (e) => e.kode === '42501', f);
  }
  await assert.rejects(panggil(db, 'profil_updateprefemail', {}, { peran: 'anon' }), (e) => e.kode === '42501');
});
