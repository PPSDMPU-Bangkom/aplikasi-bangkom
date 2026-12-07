// Pengujian SQL cadangan_ambil dan cadangan_pulihkan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, aturWaktu, panggil, bukaSesi } from '../bantu/pg.js';
import { SEED_LAMA, keSeedBaru, PELAKU, SEKARANG } from '../bantu/seed.js';

const server = (db, fungsi, payload = {}) => panggil(db, fungsi, payload, { peran: 'service_role' });
const sebagai = (db, u, fungsi, payload = {}) => panggil(db, fungsi, payload, { email: u.email, sesi: `s-${u.id}` });
const galat = (kode, pesan) => (e) => e.kode === kode && (!pesan || e.pesan === pesan);

test('cadangan lalu pulihkan ke database baru menghasilkan isi yang sama', async () => {
  const db1 = await bukaDb();
  await aturWaktu(db1, SEKARANG);
  await isi(db1, keSeedBaru(SEED_LAMA));
  await db1.query('select bk.isi_berkas()');

  const a = await server(db1, 'cadangan_ambil', {});
  assert.equal(a.versi, 1);
  assert.equal(a.dibuat, SEKARANG);
  assert.equal('sesi_login' in a.tabel, false);

  // Pastikan kolom urut tidak terbawa di hasil cadangan.
  for (const baris of Object.values(a.tabel).flat()) {
    assert.equal('urut' in baris, false);
  }

  const db2 = await bukaDb();
  await aturWaktu(db2, SEKARANG);
  const resPulih = await server(db2, 'cadangan_pulihkan', a);
  assert.equal(resPulih.jumlah.anggota, SEED_LAMA.Users.length);
  assert.equal(resPulih.jumlah.surat, SEED_LAMA.Surat.length);

  const b = await server(db2, 'cadangan_ambil', {});
  assert.deepEqual(b.tabel, a.tabel);
});

test('pulihkan menolak database yang sudah berisi anggota (CONFLICT)', async () => {
  const db = await bukaDb();
  await isi(db, {
    tabel: {
      anggota: [{ id: 'a-1', nama: 'Admin Uji', email: 'admin@example.test', role: 'admin', aktif: true }]
    }
  });

  await assert.rejects(
    server(db, 'cadangan_pulihkan', { versi: 1, tabel: { anggota: [] } }),
    galat('CONFLICT', 'Database tujuan sudah berisi data anggota. Pemulihan hanya boleh ke database kosong.')
  );
});

test('pulihkan menolak versi tidak dikenal (VALIDATION)', async () => {
  const db = await bukaDb();
  for (const versi of [undefined, null, 0, 2, '1']) {
    await assert.rejects(
      server(db, 'cadangan_pulihkan', { versi, tabel: {} }),
      galat('VALIDATION')
    );
  }
});

test('pulihkan data gaya Spreadsheet (semua teks) berhasil dan mendaftarkan berkas', async () => {
  const db = await bukaDb();
  await aturWaktu(db, SEKARANG);
  const seedTeks = keSeedBaru(SEED_LAMA);

  const hasil = await server(db, 'cadangan_pulihkan', { versi: 1, tabel: seedTeks.tabel });
  assert.ok(hasil.jumlah.berkas > 0);

  // Periksa konversi tipe boolean, tanggal, dan jsonb.
  const { rows: [admin] } = await db.query("select aktif, deleted, pref_email from bk.anggota where id = 'a-admin'");
  assert.equal(admin.aktif, true);
  assert.equal(admin.deleted, false);
  assert.deepEqual(admin.pref_email, { disposisi_baru: true, komentar_baru: false });

  const { rows: [surat] } = await db.query("select tanggal_surat, tahun, terlaksana_manual from bk.surat where id = 'sm-1'");
  assert.equal(surat.tahun, 2026);
  assert.equal(surat.terlaksana_manual, false);
  assert.ok(surat.tanggal_surat instanceof Date);

  // File milik data yang terhapus harus bertanda diarsip, yang masih aktif diarsip_at = null.
  const { rows: berkasRows } = await db.query('select drive_file_id, jenis, diarsip_at is not null as diarsip from bk.berkas');
  const petaBerkas = Object.fromEntries(berkasRows.map((r) => [r.drive_file_id, r]));

  // drive-f1 (surat_file aktif) -> belum diarsip; drive-f2 (surat_file deleted) -> sudah diarsip.
  assert.equal(petaBerkas['drive-f1'].diarsip, false);
  assert.equal(petaBerkas['drive-f2'].diarsip, true);
  // drive-tl-1 (tindak_lanjut aktif) -> belum diarsip.
  assert.equal(petaBerkas['drive-tl-1'].diarsip, false);
  // drive-surat-dokter (absensi aktif) -> belum diarsip.
  assert.equal(petaBerkas['drive-surat-dokter'].diarsip, false);
});

test('data yang ditambahkan setelah pemulihan tetap berada di urutan paling akhir', async () => {
  const db = await bukaDb();
  await aturWaktu(db, SEKARANG);
  await server(db, 'cadangan_pulihkan', { versi: 1, tabel: keSeedBaru(SEED_LAMA).tabel });
  await bukaSesi(db, PELAKU.ADMIN.email, `s-${PELAKU.ADMIN.id}`);

  // Tambah anggota baru pada detik yang sama dengan SEKARANG.
  const baru = await sebagai(db, PELAKU.ADMIN, 'anggota_create', {
    nama: 'Zebra Anggota Baru',
    email: 'zebra@example.test',
    role: 'anggota'
  });

  const daftar = await sebagai(db, PELAKU.ADMIN, 'anggota_list', {});
  const urutanId = daftar.items.map((x) => x.id);
  assert.equal(urutanId.at(-1), baru.item.id);

  // Pastikan urutan sequence identity lebih besar dari baris hasil pemulihan.
  const { rows } = await db.query('select id, urut from bk.anggota order by urut');
  assert.equal(rows.at(-1).id, baru.item.id);
  assert.ok(rows.at(-1).urut > rows.at(-2).urut);
});

test('anggota tidak bisa memanggil cadangan_ambil maupun cadangan_pulihkan', async () => {
  const db = await bukaDb();
  await isi(db, { tabel: { anggota: [{ id: 'a-1', nama: 'Admin', email: 'admin@example.test', role: 'admin', aktif: true }] } });
  await bukaSesi(db, 'admin@example.test', 's-a-1');

  for (const fn of ['cadangan_ambil', 'cadangan_pulihkan']) {
    await assert.rejects(
      panggil(db, fn, {}, { email: 'admin@example.test', sesi: 's-a-1' }),
      (e) => e.kode === '42501'
    );
  }
});
