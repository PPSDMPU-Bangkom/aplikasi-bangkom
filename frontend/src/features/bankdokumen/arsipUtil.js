// Arsip gabungan Bank Dokumen: file dari Persuratan dan Kegiatan, disusun tahun lalu sumber.
export const URUTAN_SUMBER = ['Surat Masuk', 'Surat Keluar', 'Surat Keputusan', 'Nota Dinas', 'Surat Tugas', 'Tindak Lanjut', 'Kegiatan'];

export function saringArsip(items, { tahun, sumber, cari }) {
  const kata = (cari || '').trim().toLowerCase();
  return items.filter((i) => (!tahun || String(i.tahun) === tahun) && (!sumber || i.sumber === sumber)
    && (!kata || `${i.nama} ${i.induk} ${i.sub}`.toLowerCase().includes(kata)));
}

// [{ tahun, sumber: [{ nama, items }] }], tahun terbaru dulu, sumber menurut URUTAN_SUMBER, isi tetap urutan masuk (terbaru dulu).
export function susunArsip(items) {
  const tahun = [...new Set(items.map((i) => i.tahun))].sort((a, b) => b - a);
  return tahun.map((t) => ({
    tahun: t,
    sumber: URUTAN_SUMBER.map((nama) => ({ nama, items: items.filter((i) => i.tahun === t && i.sumber === nama) }))
      .filter((s) => s.items.length)
  }));
}

// Satu surat atau kegiatan = satu kelompok, urutan kemunculan dipertahankan (sudah terbaru dulu).
export function perInduk(items) {
  const peta = new Map();
  for (const i of items) {
    if (!peta.has(i.tautan)) peta.set(i.tautan, { tautan: i.tautan, induk: i.induk, tanggal: i.tanggal, items: [] });
    peta.get(i.tautan).items.push(i);
  }
  return [...peta.values()];
}
