import test from 'node:test';
import assert from 'node:assert/strict';
import { buatAntrean } from '../frontend/src/lib/antreanUnggah.js';

function siapkan(kirim) {
  const dunia = { sesi: 'sesi-a', terkirim: [] };
  dunia.antrean = buatAntrean({
    baca: async (file) => `isi:${file.name}`,
    sesi: () => dunia.sesi,
    kirim: async (action, payload) => {
      dunia.terkirim.push({ action, ...payload });
      return kirim ? kirim(payload, dunia) : {};
    }
  });
  return dunia;
}

const tugas = (...nama) => ({
  action: 'surat.uploadFile',
  data: { surat_id: 's1' },
  files: nama.map((n) => ({ name: n })),
  kunci: 's1',
  tempat: { teks: 'Surat 001', ke: '/persuratan/s1' }
});

test('file dikirim berurutan dan hitungan antrean turun', async () => {
  const dunia = siapkan();
  const jalan = dunia.antrean.tambah(tugas('a.pdf', 'b.pdf'));
  assert.equal(dunia.antrean.keadaan().antre.length, 2);
  await jalan;
  assert.deepEqual(dunia.terkirim.map((x) => x.nama), ['a.pdf', 'b.pdf']);
  assert.equal(dunia.terkirim[0].surat_id, 's1');
  assert.equal(dunia.terkirim[0].content_base64, 'isi:a.pdf');
  const akhir = dunia.antrean.keadaan();
  assert.equal(akhir.antre.length, 0);
  assert.equal(akhir.berhasil, 2);
  assert.equal(akhir.selesai, 2);
  assert.deepEqual(akhir.pesan, []);
});

test('file gagal dicatat beserta tempatnya, file berikutnya tetap jalan', async () => {
  const dunia = siapkan((p) => {
    if (p.nama === 'a.pdf') throw new Error('Drive penuh.');
    return {};
  });
  await dunia.antrean.tambah(tugas('a.pdf', 'b.pdf'));
  const { pesan, berhasil } = dunia.antrean.keadaan();
  assert.equal(berhasil, 1);
  assert.equal(pesan.length, 1);
  assert.equal(pesan[0].jenis, 'gagal');
  assert.equal(pesan[0].nama, 'a.pdf');
  assert.equal(pesan[0].teks, 'Drive penuh.');
  assert.equal(pesan[0].tempat.ke, '/persuratan/s1');

  dunia.antrean.tutup(pesan[0].id);
  assert.deepEqual(dunia.antrean.keadaan().pesan, []);
});

test('peringatan dari server tidak hilang diam-diam', async () => {
  const dunia = siapkan(() => ({ warning: 'Akses bukti belum diberikan.' }));
  await dunia.antrean.tambah(tugas('a.pdf'));
  const { pesan, berhasil } = dunia.antrean.keadaan();
  assert.equal(berhasil, 1);
  assert.equal(pesan[0].jenis, 'peringatan');
});

test('sesi berganti: file sisa tidak dikirim atas nama sesi lain', async () => {
  const dunia = siapkan((p, d) => {
    d.sesi = 'sesi-b';
    return {};
  });
  await dunia.antrean.tambah(tugas('a.pdf', 'b.pdf'));
  assert.deepEqual(dunia.terkirim.map((x) => x.nama), ['a.pdf']);
  assert.equal(dunia.antrean.keadaan().pesan[0].nama, 'b.pdf');
});

test('kosongkan membatalkan yang belum terkirim', async () => {
  const dunia = siapkan();
  const jalan = dunia.antrean.tambah(tugas('a.pdf'));
  dunia.antrean.kosongkan();
  await jalan;
  assert.deepEqual(dunia.terkirim, []);
  assert.equal(dunia.antrean.keadaan().antre.length, 0);
});

test('hitungan berhasil mulai dari nol untuk kelompok unggahan baru', async () => {
  const dunia = siapkan();
  await dunia.antrean.tambah(tugas('a.pdf'));
  await dunia.antrean.tambah(tugas('b.pdf'));
  assert.equal(dunia.antrean.keadaan().berhasil, 1);
  assert.equal(dunia.antrean.keadaan().selesai, 2);
});
