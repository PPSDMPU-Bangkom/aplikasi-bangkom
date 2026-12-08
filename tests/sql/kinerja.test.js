// Rekap kinerja tim di Beranda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bukaDb, isi, panggil, bukaSesi, aturWaktu } from '../bantu/pg.js';

const orang = (id, extra = {}) => ({ id, nama: id.toUpperCase(), email: `${id}@example.test`, role: 'anggota', aktif: true, ...extra });
const rekap = (db, payload) => panggil(db, 'kinerja_list', payload, { email: 'ani@example.test', sesi: 's-ani' });
const d = (id, penerima_id, extra) => ({ id, surat_id: 's-1', penerima_id, instruksi: 'x', status: 'belum_dikerjakan', ...extra });

async function siapkan() {
  const db = await bukaDb();
  await aturWaktu(db, '2026-12-10T09:00:00+07:00');
  await isi(db, { tabel: {
    anggota: [orang('ani'), orang('budi'), orang('lama', { aktif: false })],
    surat: [{ id: 's-1', jenis: 'masuk', perihal: 'Uji' }, { id: 's-hapus', jenis: 'masuk', perihal: 'Hapus', deleted: true }],
    disposisi: [
      // 2 hari (1 Des -> 3 Des) dan 3 hari (1 Des -> 4 Des): rata-rata 2,5.
      d('d1', 'ani', { status: 'selesai', created_at: '2026-12-01T08:00:00+07:00', selesai_at: '2026-12-03T17:00:00+07:00' }),
      d('d2', 'ani', { status: 'selesai', created_at: '2026-12-01T23:30:00+07:00', selesai_at: '2026-12-04T00:10:00+07:00' }),
      d('d3', 'ani', { deadline: '2026-12-09', created_at: '2026-12-02T08:00:00+07:00' }),
      d('d4', 'ani', { deadline: '2026-12-10', status: 'proses', created_at: '2026-12-02T08:00:00+07:00' }),
      d('d5', 'budi', { created_at: '2026-11-30T23:59:00+07:00' }),
      d('d6', 'budi', { created_at: '2025-12-05T08:00:00+07:00' }),
      d('d7', 'budi', { created_at: '2026-12-02T08:00:00+07:00', deleted: true }),
      d('d8', 'budi', { surat_id: 's-hapus', created_at: '2026-12-02T08:00:00+07:00' })
    ]
  } });
  await bukaSesi(db, 'ani@example.test', 's-ani');
  return db;
}

test('menghitung aktif, terlambat, selesai, dan rata-rata hari per anggota aktif', async () => {
  const db = await siapkan();
  const hasil = await rekap(db, { tahun: 2026, bulan: 12 });
  assert.deepEqual(hasil.items, [
    { id: 'ani', nama: 'ANI', aktif: 2, terlambat: 1, selesai: 2, rata_hari: 2.5 },
    { id: 'budi', nama: 'BUDI', aktif: 0, terlambat: 0, selesai: 0, rata_hari: null }
  ]);
  assert.deepEqual([hasil.tahun, hasil.bulan], [2026, 12]);
});

test('periode: bulan memakai jam WIB, bulan 0 = setahun, tanpa isian = bulan ini', async () => {
  const db = await siapkan();
  const budi = async (p) => (await rekap(db, p)).items[1].aktif;
  assert.equal(await budi({ tahun: 2026, bulan: 11 }), 1);
  assert.equal(await budi({ tahun: 2026, bulan: 0 }), 1);
  assert.equal(await budi({ tahun: 2025, bulan: 0 }), 1);
  assert.equal(await budi({}), 0);
});

test('periode tidak masuk akal ditolak; anonim tidak bisa memanggil', async () => {
  const db = await siapkan();
  for (const p of [{ tahun: 1999 }, { tahun: 'abc' }, { bulan: 13 }, { bulan: -1 }, { bulan: 1.5 }]) {
    await assert.rejects(rekap(db, p), (e) => e.kode === 'VALIDATION', JSON.stringify(p));
  }
  await assert.rejects(panggil(db, 'kinerja_list', {}, { peran: 'anon' }), (e) => e.kode === '42501');
});
