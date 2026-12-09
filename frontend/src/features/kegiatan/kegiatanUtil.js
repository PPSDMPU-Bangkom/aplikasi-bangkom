// Bangkom sebagai penyelenggara. Daftar ini harus sama dengan yang dicek di database (0019_kegiatan.sql).
export const JENIS_KEGIATAN = ['Diklat', 'Bimtek', 'Workshop', 'Seminar', 'Sosialisasi', 'Rapat Koordinasi', 'Ujian/Sertifikasi', 'Lainnya'];
export const KATEGORI_DOKUMEN = ['Daftar Hadir', 'Tanda Terima', 'Dokumentasi', 'Notulen', 'Laporan', 'Lainnya'];

export const saringKegiatan = (items, { tahun, jenis, cari }) => {
  const kata = (cari || '').trim().toLowerCase();
  return items.filter((k) => (!tahun || k.tanggal_mulai.slice(0, 4) === tahun) && (!jenis || k.jenis === jenis)
    && (!kata || `${k.nama} ${k.tempat} ${k.asal_peserta}`.toLowerCase().includes(kata)));
};

// Tahun-tahun yang punya kegiatan, terbaru dulu; tahun berjalan selalu ada.
export const tahunKegiatan = (items, tahunIni) => [...new Set([tahunIni, ...items.map((k) => k.tanggal_mulai.slice(0, 4))])].sort().reverse();
