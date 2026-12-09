// Hitungan halaman Agenda. Tanggal berupa teks YYYY-MM-DD, bulan YYYY-MM.

export const JENIS_AGENDA = ['Rapat', 'FGD', 'Kunjungan', 'Diklat', 'Lainnya'];

export function geserBulan(bulan, n) {
  const [t, b] = bulan.split('-').map(Number);
  return new Date(Date.UTC(t, b - 1 + n, 1)).toISOString().slice(0, 7);
}

// Minggu-minggu dalam satu bulan (mulai Senin); sel di luar bulan berisi ''.
export function kisiBulan(bulan) {
  const [t, b] = bulan.split('-').map(Number);
  const jumlah = new Date(Date.UTC(t, b, 0)).getUTCDate();
  const kosong = (new Date(Date.UTC(t, b - 1, 1)).getUTCDay() + 6) % 7;
  const sel = Array.from({ length: kosong }, () => '');
  for (let h = 1; h <= jumlah; h += 1) sel.push(`${bulan}-${String(h).padStart(2, '0')}`);
  while (sel.length % 7) sel.push('');
  return Array.from({ length: sel.length / 7 }, (_, i) => sel.slice(i * 7, i * 7 + 7));
}

export const padaTanggal = (items, ymd) => items.filter((a) => a.tanggal_mulai <= ymd && a.tanggal_selesai >= ymd);

export function saringAgenda(items, { jenis, cari }) {
  const kata = cari.trim().toLowerCase();
  return items.filter((a) => (!jenis || a.jenis === jenis)
    && (!kata || `${a.judul} ${a.lokasi} ${a.deskripsi}`.toLowerCase().includes(kata)));
}

export const jamKegiatan = (a) => [a.jam_mulai, a.jam_selesai].filter(Boolean).join('–');

export const tautanSah = (teks) => /^https?:\/\/\S+$/i.test(teks);

// Jenis file kegiatan. File lama (tanpa jenis) dikira dari tipenya: gambar = Dokumentasi, selain itu = Lainnya.
export const KATEGORI_DOKUMEN = ['Notulen', 'Daftar Hadir', 'Tanda Terima', 'Dokumentasi', 'Lainnya'];
export const kategoriFile = (f) => (KATEGORI_DOKUMEN.includes(f.kategori) ? f.kategori : (f.mime || '').startsWith('image/') ? 'Dokumentasi' : 'Lainnya');
