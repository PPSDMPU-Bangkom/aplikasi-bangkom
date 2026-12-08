// Beda antara Bank Dokumen, Pustaka Regulasi, dan Buku Kontak hanya ada di sini.
// isian: [kunci, label, props input]. Kunci yang sama dipakai di database (bk.pustaka.data).
export const STATUS_REGULASI = {
  Berlaku: 'badge badge-aktif',
  Dicabut: 'badge badge-terlambat',
  Diganti: 'badge badge-mendekati'
};

export const MODUL = {
  dokumen: {
    judul: 'Bank Dokumen & Template',
    keterangan: 'Template dan dokumen yang sering dipakai. Versi lama tetap tersimpan.',
    benda: 'dokumen',
    labelJudul: 'Nama dokumen',
    adaFile: true,
    tombolUnggah: 'Upload versi baru',
    isian: [['deskripsi', 'Deskripsi', { type: 'textarea' }]]
  },
  regulasi: {
    judul: 'Pustaka Regulasi',
    keterangan: 'SKKNI, skema sertifikasi, peraturan, dan pedoman beserta status berlakunya.',
    benda: 'regulasi',
    labelJudul: 'Judul',
    adaFile: true,
    tombolUnggah: 'Upload file',
    isian: [
      ['nomor', 'Nomor', {}],
      ['tahun', 'Tahun', { inputMode: 'numeric', pattern: '(19|20)[0-9]{2}', maxLength: 4, title: '4 angka, contoh 2026' }],
      ['status', 'Status', { type: 'select', options: Object.keys(STATUS_REGULASI), required: true }],
      ['diganti_oleh', 'Diganti oleh', { hint: 'Isi bila statusnya Diganti.' }],
      ['tag', 'Tag', { hint: 'Pisahkan dengan koma.' }],
      ['ringkasan', 'Ringkasan', { type: 'textarea' }]
    ]
  },
  kontak: {
    judul: 'Buku Kontak',
    keterangan: 'Kontak UPT, instansi, LSP, dan mitra kerja unit.',
    benda: 'kontak',
    labelJudul: 'Nama',
    adaFile: false,
    isian: [
      ['instansi', 'Instansi atau unit', {}],
      ['jabatan', 'Jabatan', {}],
      ['hp', 'Nomor HP', { type: 'tel', pattern: '\\+?[0-9][0-9 \\(\\)\\-]{4,24}', title: 'Angka, boleh diawali +' }],
      ['email', 'Email', { type: 'email' }],
      ['catatan', 'Catatan', { type: 'textarea' }]
    ]
  }
};

// wa.me butuh kode negara tanpa tanda: 0812-... menjadi 62812...
export function nomorWa(hp) {
  const angka = String(hp || '').replace(/\D/g, '');
  return angka.startsWith('0') ? `62${angka.slice(1)}` : angka;
}

// Semua kata harus ada di judul, kategori, atau salah satu isian.
export function saringPustaka(items, { kategori = '', tahun = '', status = '', cari = '' }) {
  const kata = cari.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((i) => {
    if (kategori && i.kategori !== kategori) return false;
    if (tahun && i.data.tahun !== tahun) return false;
    if (status && i.data.status !== status) return false;
    const teks = [i.judul, i.kategori, ...Object.values(i.data)].join(' ').toLowerCase();
    return kata.every((k) => teks.includes(k));
  });
}
