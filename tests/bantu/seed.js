// Data palsu bersama untuk uji pembanding. Bentuknya persis sel Spreadsheet: semua teks.
import fs from 'node:fs';
import vm from 'node:vm';
import { muatBackendLama } from './backendLama.js';

export const HARI_INI = '2026-12-08';
export const SEKARANG = '2026-12-08T10:00:00+07:00';

const SKEMA = muatBackendLama({}).skema;
const jam = (tgl, pukul = '09:00:00') => `${tgl}T${pukul}+07:00`;

// Baris lengkap: kolom yang tidak diisi = sel kosong. Salah ketik nama kolom langsung gagal.
function baris(sheet, isi) {
  for (const k of Object.keys(isi)) {
    if (!SKEMA[sheet].includes(k)) throw new Error(`Kolom ${k} tidak ada di ${sheet}`);
  }
  const kosong = Object.fromEntries(SKEMA[sheet].map((k) => [k, '']));
  return { ...kosong, deleted: 'false', updated_at: isi.created_at || '', updated_by: isi.created_by || '', ...isi };
}
const daftar = (sheet, list) => list.map((isi) => baris(sheet, isi));
const json = (nilai) => JSON.stringify(nilai);

export const PELAKU = {
  ADMIN: { id: 'a-admin', nama: 'Admin Uji', email: 'admin@example.test' },
  ADMIN2: { id: 'a-admin2', nama: 'Admin Dua Uji', email: 'admin2@example.test' },
  BUDI: { id: 'a-budi', nama: 'Budi Uji', email: 'budi@example.test' },
  CITRA: { id: 'a-citra', nama: 'Citra Uji', email: 'citra@example.test' },
  DEWI: { id: 'a-dewi', nama: 'Dewi Uji', email: 'dewi@example.test' },
  EKO: { id: 'a-eko', nama: 'Eko Uji', email: 'eko@example.test' }
};

const anggota = (p, hari, lain = {}) => ({
  ...p, role: 'anggota', aktif: 'true', created_at: jam(hari), created_by: 'a-admin', ...lain
});

const berkas = (n) => ({ id: `tlf-${n}`, drive_file_id: `drive-tl-${n}`, nama: `lampiran-${n}.pdf`, mime: 'application/pdf', ukuran: 1000 + n });

const surat = (id, jenis, hari, lain = {}) => ({
  id, jenis, tahun: '2026', nomor_surat: `${id}/UJI/2026`, tanggal_surat: hari, perihal: `Perihal ${id}`,
  sifat: 'Biasa', terlaksana_manual: 'false', created_at: jam(hari), created_by: 'a-budi', ...lain
});

const disp = (id, suratId, penerima, status, lain = {}) => ({
  id, surat_id: suratId, penerima_id: penerima, instruksi: `Instruksi ${id}`, status,
  status_by: 'a-admin', status_at: jam('2026-12-02'), created_at: jam('2026-12-02'), created_by: 'a-admin', ...lain
});

const log = (id, pukul, user, aksi, entitas, entitasId, detail) => ({
  id, created_at: jam('2026-12-03', pukul), created_by: user, user_id: user, aksi, entitas, entitas_id: entitasId,
  detail: typeof detail === 'string' ? detail : json(detail)
});

const absen = (id, user, tanggal, status, lain = {}) => ({
  id, user_id: user, tanggal, status, created_at: jam('2026-12-01'), created_by: user, ...lain
});

const bukti = (nama) => ({ bukti_file_id: `drive-${nama}`, bukti_nama: `${nama}.pdf`, bukti_mime: 'application/pdf', bukti_ukuran: '2048' });

export const SEED_LAMA = {
  Users: daftar('Users', [
    anggota(PELAKU.ADMIN, '2026-01-01', {
      role: 'admin', created_by: 'system', foto_url: 'https://lh3.googleusercontent.com/a/uji',
      pref_email: json({ disposisi_baru: true, komentar_baru: false })
    }),
    anggota(PELAKU.ADMIN2, '2026-01-02', { role: 'admin', aktif: 'false' }),
    anggota(PELAKU.BUDI, '2026-01-03'),
    anggota(PELAKU.CITRA, '2026-01-04', { updated_at: '', updated_by: '', created_by: '' }),
    anggota(PELAKU.DEWI, '2026-01-05', { aktif: 'false' }),
    anggota(PELAKU.EKO, '2026-01-06', { aktif: 'false', deleted: 'true' })
  ]),

  Surat: daftar('Surat', [
    surat('sm-1', 'masuk', '2026-12-01', {
      no_agenda: '001', tanggal_terima_kirim: '2026-12-01', asal_tujuan: 'Biro Uji', ringkasan: 'Ringkasan uji', sifat: 'Segera'
    }),
    surat('sm-2', 'masuk', '2026-12-02', { tanggal_terima_kirim: '2026-12-02', asal_tujuan: 'Dinas Uji', deadline: '2026-12-05' }),
    surat('sm-3', 'masuk', '2026-12-02', { tanggal_terima_kirim: '2026-12-02', asal_tujuan: 'Dinas Uji', deleted: 'true' }),
    surat('sk-1', 'keluar', '2026-12-03', { tanggal_terima_kirim: '2026-12-03', asal_tujuan: 'Biro Uji', balasan_dari_id: 'sm-1' }),
    surat('sk-2', 'keluar', '2026-12-04', { tanggal_terima_kirim: '2026-12-04', asal_tujuan: 'Dinas Uji', balasan_dari_id: 'sm-3', sifat: '' }),
    // kep-1 dan nd-1 dicatat pada detik yang sama: urutannya mengikuti urutan baris.
    surat('kep-1', 'sk', '2026-12-05', {
      terlaksana_manual: 'true', terlaksana_at: jam('2026-12-06'), terlaksana_by: 'a-citra', created_by: 'a-admin'
    }),
    surat('nd-1', 'nota_dinas', '2026-12-05', { deadline: '2026-12-07', created_by: '', updated_at: '', updated_by: '' }),
    surat('st-1', 'surat_tugas', '2026-12-06', { deadline: '2026-12-31', sifat: 'Rahasia', created_by: 'a-eko' })
  ]),

  SuratFile: daftar('SuratFile', [
    { id: 'f-1', surat_id: 'sm-1', drive_file_id: 'drive-f1', nama: 'surat.pdf', mime: 'application/pdf', ukuran: '1234', created_at: jam('2026-12-01'), created_by: 'a-budi' },
    { id: 'f-2', surat_id: 'sm-1', drive_file_id: 'drive-f2', nama: 'lama.pdf', mime: 'application/pdf', ukuran: '', created_at: jam('2026-12-01'), created_by: 'a-budi', deleted: 'true' },
    { id: 'f-3', surat_id: 'sm-1', drive_file_id: 'drive-f3', nama: 'foto.jpg', mime: 'image/jpeg', ukuran: '', created_at: jam('2026-12-01'), created_by: 'a-citra' }
  ]),

  Disposisi: daftar('Disposisi', [
    disp('d-1', 'sm-1', 'a-budi', 'belum_dikerjakan', { deadline: '2026-12-06', catatan: 'Catatan uji' }),
    disp('d-2', 'sm-1', 'a-citra', 'belum_dikerjakan', { status_by: '', status_at: '' }),
    disp('d-3', 'sm-2', 'a-budi', 'selesai', { deadline: '2026-12-04', selesai_at: jam('2026-12-04'), status_by: 'a-budi' }),
    disp('d-4', 'sm-2', 'a-dewi', 'selesai', { selesai_at: jam('2026-12-04') }),
    disp('d-5', 'st-1', 'a-budi', 'proses', { deadline: '2026-12-10' }),
    disp('d-6', 'st-1', 'a-citra', 'selesai', { selesai_at: jam('2026-12-07') }),
    disp('d-7', 'sk-1', 'a-budi', '', { deadline: '2026-12-20', created_at: jam('2026-12-03') }),
    disp('d-8', 'sk-2', 'a-budi', 'belum_dikerjakan', { created_at: jam('2026-12-04') }),
    disp('d-9', 'kep-1', 'a-budi', 'belum_dikerjakan', { deleted: 'true' }),
    disp('d-10', 'sm-3', 'a-budi', 'belum_dikerjakan', { deadline: '2026-12-09' }),
    disp('d-11', 'st-1', 'a-budi', 'belum_dikerjakan', { deadline: '2026-12-10', created_by: 'a-eko' }),
    disp('d-12', 'sm-1', 'a-budi', 'belum_dikerjakan', { created_at: jam('2026-12-07') })
  ]),

  TindakLanjut: daftar('TindakLanjut', [
    { id: 't-1', disposisi_id: 'd-1', surat_id: 'sm-1', isi: 'Laporan pertama', file_ids: json([berkas(1), berkas(2)]), surat_balasan_id: 'sk-1', created_at: jam('2026-12-03'), created_by: 'a-budi' },
    { id: 't-2', surat_id: 'sm-1', isi: '', file_ids: '', surat_balasan_id: 'sm-3', created_at: jam('2026-12-04'), created_by: 'a-citra' },
    { id: 't-3', surat_id: 'sm-1', isi: 'Dihapus', file_ids: '[]', created_at: jam('2026-12-04'), created_by: 'a-citra', deleted: 'true' }
  ]),

  Komentar: daftar('Komentar', [
    { id: 'k-1', surat_id: 'sm-1', isi: 'Komentar pertama', created_at: jam('2026-12-02', '10:00:00'), created_by: 'a-citra' },
    { id: 'k-2', surat_id: 'sm-1', isi: 'Komentar terhapus', created_at: jam('2026-12-02', '11:00:00'), created_by: 'a-budi', deleted: 'true' },
    { id: 'k-3', surat_id: 'sm-1', isi: '=1+1 bukan rumus', created_at: jam('2026-12-02', '08:00:00'), created_by: 'a-dewi' }
  ]),

  Absensi: daftar('Absensi', [
    absen('ab-1', 'a-budi', '2026-12-01', 'WFO'),
    absen('ab-2', 'a-budi', '2026-12-02', 'Sakit', { keterangan: 'Demam', ...bukti('surat-dokter') }),
    absen('ab-3', 'a-budi', '2026-12-14', 'Cuti', { jenis_cuti: 'Tahunan', keterangan: 'Acara keluarga', ...bukti('izin-cuti') }),
    absen('ab-4', 'a-budi', '2026-12-15', 'Cuti', { jenis_cuti: 'Tahunan', ...bukti('izin-cuti') }),
    absen('ab-5', 'a-budi', '2026-12-16', 'Cuti', { jenis_cuti: 'Tahunan', ...bukti('izin-cuti'), updated_by: 'a-admin' }),
    absen('ab-6', 'a-citra', '2026-12-01', 'Dinas Luar', { keterangan: 'Rapat', ...bukti('surat-tugas'), bukti_nama: '', bukti_mime: '', bukti_ukuran: '' }),
    absen('ab-7', 'a-citra', '2026-12-21', 'Cuti', { jenis_cuti: 'Alasan Penting', updated_at: '', updated_by: '' }),
    absen('ab-8', 'a-citra', '2026-12-22', 'WFH', { deleted: 'true' })
  ]),

  SaldoCuti: daftar('SaldoCuti', [
    { id: 'sc-1', user_id: 'a-budi', tahun: '2026', saldo_awal: '12', sisa_tahun_lalu: '4', created_at: jam('2026-01-10'), created_by: 'a-admin' },
    { id: 'sc-2', user_id: 'a-budi', tahun: '2027', saldo_awal: '12', sisa_tahun_lalu: '9', created_at: jam('2026-01-10'), created_by: 'a-admin' },
    { id: 'sc-3', user_id: 'a-citra', tahun: '2026', saldo_awal: '10', sisa_tahun_lalu: '', created_at: jam('2026-01-10'), created_by: 'a-admin' }
  ]),

  HariLibur: daftar('HariLibur', [
    { id: 'hl-1', tanggal: '2026-12-24', jenis: 'cuti_bersama', nama: 'Natal', created_at: jam('2026-01-01'), created_by: 'system' },
    { id: 'hl-2', tanggal: '2026-12-25', jenis: 'libur', nama: 'Natal', created_at: jam('2026-01-01'), created_by: 'system' }
  ]),

  LogAktivitas: daftar('LogAktivitas', [
    log('l-1', '07:00:00', 'a-admin', 'login', 'Users', 'a-admin', 'Masuk ke aplikasi'),
    log('l-2', '07:05:00', 'a-budi', 'login', 'Users', 'a-budi', 'Masuk ke aplikasi'),
    log('l-3', '08:00:00', 'a-budi', 'login', 'Users', 'a-budi', 'Masuk ke aplikasi'),
    log('l-4', '09:00:00', 'a-budi', 'create', 'Surat', 'sm-1', { surat_id: 'sm-1' }),
    log('l-5', '09:01:00', 'a-budi', 'upload', 'SuratFile', 'f-1', { surat_id: 'sm-1', nama: 'surat.pdf' }),
    log('l-6', '09:02:00', 'a-admin', 'create', 'Disposisi', 'd-1', { surat_id: 'sm-1', penerima_id: 'a-budi', instruksi: 'Segera', deadline: '' }),
    log('l-7', '09:02:00', 'a-admin', 'create', 'Disposisi', 'd-2', { surat_id: 'sm-1', penerima_id: 'a-citra', instruksi: '' }),
    log('l-8', '09:03:00', 'a-budi', 'status', 'Disposisi', 'd-1', { surat_id: 'sm-1', penerima_id: 'a-budi', status_baru: 'proses' }),
    log('l-9', '09:04:00', 'a-budi', 'status', 'Disposisi', 'd-1', { surat_id: 'sm-1', penerima_id: 'a-budi', status_baru: 'aneh' }),
    log('l-10', '09:05:00', 'a-admin', 'update', 'Disposisi', 'd-1', { surat_id: 'sm-1', penerima_id: 'a-budi' }),
    log('l-11', '09:06:00', 'a-admin', 'delete', 'Disposisi', 'd-9', { surat_id: 'sm-1', penerima_nama: 'Nama Lama' }),
    log('l-12', '09:07:00', 'a-budi', 'create', 'TindakLanjut', 't-1', { surat_id: 'sm-1' }),
    log('l-13', '09:08:00', 'a-budi', 'upload', 'TindakLanjut', 't-1', { surat_id: 'sm-1', nama: 'lampiran-1.pdf' }),
    log('l-14', '09:09:00', 'a-citra', 'delete', 'TindakLanjut', 't-3', { surat_id: 'sm-1' }),
    log('l-15', '09:10:00', 'a-citra', 'create', 'Komentar', 'k-1', { surat_id: 'sm-1' }),
    log('l-16', '09:11:00', 'a-admin', 'delete', 'Komentar', 'k-2', { surat_id: 'sm-1' }),
    log('l-17', '09:12:00', 'a-budi', 'delete', 'SuratFile', 'f-2', { surat_id: 'sm-1' }),
    log('l-18', '09:13:00', 'a-budi', 'update', 'Surat', 'sm-1', 'bukan json'),
    log('l-19', '09:14:00', 'system', 'pulihkan', 'Surat', 'sm-1', ''),
    log('l-20', '09:15:00', 'a-hilang', 'delete', 'Surat', 'sm-1', { surat_id: 'sm-1' }),
    log('l-21', '09:16:00', 'a-citra', 'terlaksana', 'Surat', 'kep-1', { surat_id: 'kep-1', terlaksana: true }),
    log('l-22', '09:17:00', 'a-citra', 'terlaksana', 'Surat', 'kep-1', { surat_id: 'kep-1', terlaksana: false })
  ]).concat(baris('LogAktivitas', { ...log('l-23', '09:18:00', 'a-budi', 'update', 'Surat', 'sm-1', ''), deleted: 'true' })),

  Pengaturan: daftar('Pengaturan', [
    { id: 'p-1', kunci: 'sisa_cuti_maks', nilai: '6' },
    { id: 'p-2', kunci: 'cuti_bersama_potong_saldo', nilai: 'false' },
    { id: 'p-3', kunci: 'saldo_cuti_tahunan_default', nilai: '12' },
    { id: 'p-4', kunci: 'max_upload_mb', nilai: '20' }
  ])
};

const PETA_SHEET = vm.runInNewContext(
  fs.readFileSync(new URL('../../berkas/PetaSheet.js', import.meta.url), 'utf8') + '\nPETA_SHEET;'
);

export function keSeedBaru(seedLama) {
  return { tabel: Object.fromEntries(Object.entries(seedLama).map(([sheet, rows]) => [PETA_SHEET[sheet], rows])) };
}

// [aksi, payload, pelaku]. Ditambah tiap kali satu kelompok fungsi dipindah.
export const KASUS_BACA = [
  ['auth.me', {}, PELAKU.ADMIN],
  ['auth.me', {}, PELAKU.BUDI],
  ['auth.me', {}, PELAKU.CITRA],
  ['anggota.list', {}, PELAKU.ADMIN],
  ['anggota.list', {}, PELAKU.BUDI],
  ['surat.list', {}, PELAKU.ADMIN],
  ['surat.list', {}, PELAKU.BUDI],
  ['surat.list', { jenis: 'masuk' }, PELAKU.CITRA],
  // Setiap dokumen seed yang masih ada, dilihat admin dan anggota.
  ...SEED_LAMA.Surat.filter((s) => s.deleted !== 'true').flatMap((s) => [
    ['surat.detail', { id: s.id }, PELAKU.ADMIN],
    ['surat.detail', { id: s.id }, PELAKU.BUDI]
  ]),
  ['tugas.list', {}, PELAKU.ADMIN],
  ['tugas.list', {}, PELAKU.BUDI],
  ['tugas.list', {}, PELAKU.CITRA],
  ['harilibur.list', {}, PELAKU.BUDI],
  ['harilibur.list', { tahun: 2026 }, PELAKU.ADMIN],
  ['saldocuti.list', { tahun: 2026 }, PELAKU.ADMIN],
  ['saldocuti.list', { tahun: 2027 }, PELAKU.ADMIN],
  ['saldocuti.list', { tahun: 2027 }, PELAKU.BUDI],
  ['saldocuti.list', {}, PELAKU.CITRA],
  ['absensi.list', { bulan: '2026-12' }, PELAKU.ADMIN],
  ['absensi.list', { bulan: '2026-12' }, PELAKU.BUDI],
  ['absensi.list', { bulan: '2026-12' }, PELAKU.CITRA],
  ['absensi.list', { bulan: '2027-01' }, PELAKU.ADMIN],
  ['absensi.list', { bulan: '2027-01' }, PELAKU.BUDI],
  ['absensi.list', { bulan: '2027-01' }, PELAKU.CITRA]
];

export const KASUS_TOLAK = [
  ['auth.me', {}, PELAKU.ADMIN2],
  ['auth.me', {}, PELAKU.DEWI],
  ['anggota.create', { nama: 'Baru Uji', email: 'baru@example.test' }, PELAKU.BUDI],
  ['anggota.create', { nama: 'Baru Uji', email: 'BUDI@example.test' }, PELAKU.ADMIN],
  ['anggota.update', { id: 'a-admin', nama: 'Admin Uji', role: 'anggota' }, PELAKU.ADMIN],
  ['anggota.delete', { id: 'a-eko' }, PELAKU.ADMIN],
  ['surat.list', { jenis: 'aneh' }, PELAKU.BUDI],
  ['surat.detail', { id: 'sm-3' }, PELAKU.ADMIN], // dokumen terhapus
  ['surat.delete', { id: 'sm-1' }, PELAKU.CITRA],
  ['surat.toggleTerlaksana', { id: 'sm-1' }, PELAKU.BUDI],
  ['surat.deleteFile', { id: 'f-1' }, PELAKU.CITRA],
  ['disposisi.create', { surat_id: 'sm-1', penerima_ids: ['a-dewi'], instruksi: 'x' }, PELAKU.BUDI],
  ['disposisi.updateStatus', { id: 'd-1', status: 'selesai' }, PELAKU.CITRA],
  ['disposisi.update', { id: 'd-1', instruksi: 'x' }, PELAKU.CITRA],
  ['disposisi.update', { id: 'd-3', instruksi: 'x' }, PELAKU.ADMIN], // sudah Selesai
  ['disposisi.delete', { id: 'd-9' }, PELAKU.ADMIN], // sudah terhapus
  ['tindaklanjut.create', { surat_id: 'sm-1' }, PELAKU.BUDI],
  ['tindaklanjut.delete', { id: 't-1' }, PELAKU.CITRA],
  ['komentar.create', { surat_id: 'sm-3', isi: 'x' }, PELAKU.BUDI],
  ['komentar.delete', { id: 'k-1' }, PELAKU.BUDI],
  ['harilibur.save', { tanggal: '2026-12-31', nama: 'X' }, PELAKU.BUDI],
  ['harilibur.save', { tanggal: '2026-12-25', nama: 'X' }, PELAKU.ADMIN],
  ['saldocuti.save', { user_id: 'a-budi', tahun: 2026, saldo_awal: 5 }, PELAKU.BUDI],
  ['pengaturan.updateAbsensi', { sisa_cuti_maks: 6, saldo_cuti_tahunan_default: 12 }, PELAKU.BUDI],
  ['absensi.save', { user_id: 'a-citra', tanggal: '2026-12-09', status: 'WFO' }, PELAKU.BUDI],
  ['absensi.delete', { id: 'ab-6' }, PELAKU.BUDI],
  ['absensi.deleteBukti', { id: 'ab-6' }, PELAKU.BUDI]
];
