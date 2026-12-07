/**
 * Antrean unggah di latar belakang. Hidup di luar komponen halaman, jadi file tetap
 * terkirim saat formulir sudah ditutup atau pengguna pindah menu.
 * shortcut: antrean hilang bila tab ditutup/di-refresh (ada peringatan browser); file perlu dipilih ulang.
 */
import { apiRequest, getStoredSession } from '../api/client.js';
import { readFileAsBase64 } from './format.js';

export function buatAntrean({ kirim, baca, sesi }) {
  // antre = belum selesai, berhasil = sukses pada kelompok ini,
  // selesai = total yang sudah diproses (pemicu muat ulang halaman), pesan = gagal/peringatan.
  let keadaan = { antre: [], berhasil: 0, selesai: 0, pesan: [] };
  const pendengar = new Set();
  let rantai = Promise.resolve();
  let generasi = 0;
  let nomor = 0;

  function ubah(perubahan) {
    keadaan = { ...keadaan, ...perubahan };
    pendengar.forEach((beriTahu) => beriTahu());
  }

  async function jalankan(tugas) {
    let berhasil = 0;
    let pesan = null;
    try {
      const isi = await baca(tugas.file);
      if (tugas.generasi !== generasi) return;
      // Diperiksa tepat sebelum kirim: file tidak boleh terkirim atas nama sesi lain.
      if (sesi() !== tugas.sesi) {
        throw new Error('Sesi login berakhir sebelum file terkirim.');
      }
      const hasil = await kirim(tugas.action, {
        ...tugas.data,
        nama: tugas.file.name,
        content_base64: isi
      });
      berhasil = 1;
      if (hasil?.warning) pesan = { jenis: 'peringatan', teks: hasil.warning };
    } catch (err) {
      pesan = { jenis: 'gagal', teks: err.message };
    }
    if (tugas.generasi !== generasi) return;
    ubah({
      antre: keadaan.antre.filter((x) => x !== tugas),
      berhasil: keadaan.berhasil + berhasil,
      selesai: keadaan.selesai + 1,
      pesan: pesan
        ? [...keadaan.pesan, { ...pesan, id: tugas.id, nama: tugas.file.name, tempat: tugas.tempat }]
        : keadaan.pesan
    });
  }

  return {
    keadaan: () => keadaan,
    langgan(beriTahu) {
      pendengar.add(beriTahu);
      return () => pendengar.delete(beriTahu);
    },
    // `kunci` dipakai halaman untuk menghitung file yang masih diunggah ke satu data.
    tambah({ action, data, files, kunci, tempat }) {
      const baru = files.map((file) => ({
        id: ++nomor, action, data, file, kunci, tempat, sesi: sesi(), generasi
      }));
      ubah({
        antre: [...keadaan.antre, ...baru],
        berhasil: keadaan.antre.length ? keadaan.berhasil : 0
      });
      baru.forEach((tugas) => {
        rantai = rantai.then(() => (tugas.generasi === generasi ? jalankan(tugas) : undefined));
      });
      return rantai;
    },
    tutup(id) {
      ubah({ pesan: keadaan.pesan.filter((x) => x.id !== id) });
    },
    // Sembunyikan kabar "selesai diunggah".
    rapikan() {
      ubah({ berhasil: 0 });
    },
    // Keluar dari akun: batalkan yang belum terkirim dan buang pesan.
    kosongkan() {
      generasi += 1;
      ubah({ antre: [], berhasil: 0, pesan: [] });
    }
  };
}

export const antrean = buatAntrean({
  kirim: apiRequest,
  baca: readFileAsBase64,
  sesi: getStoredSession
});
