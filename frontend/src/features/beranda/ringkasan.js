// Hitungan Beranda dari data yang sudah disediakan server. Tanggal berupa teks YYYY-MM-DD (WIB).
import { statusBawaan } from '../absensi/absensiConstants.js';

export function suratMingguIni(surat, hariIni) {
  const t = new Date(`${hariIni}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); // mundur ke Senin
  const senin = t.toISOString().slice(0, 10);
  t.setUTCDate(t.getUTCDate() + 6);
  const minggu = t.toISOString().slice(0, 10);
  return surat.filter((s) => {
    const tgl = s.tanggal_terima_kirim || String(s.created_at || '').slice(0, 10);
    return tgl >= senin && tgl <= minggu;
  }).length;
}

export function kehadiranHariIni({ anggota = [], items = [], hari_ini, hari_libur = [] }) {
  const status = new Map(items.filter((i) => i.tanggal === hari_ini).map((i) => [i.user_id, i.status]));
  // Tanpa catatan: aturan bawaan tim (WFO, Jumat WFH; kosong di akhir pekan/libur).
  const bawaan = statusBawaan(hari_ini, hari_libur);
  return anggota.filter((a) => a.aktif).map((a) => ({ id: a.id, nama: a.nama, status: status.get(a.id) || bawaan }));
}

// Kegiatan yang berlangsung hari ini sampai 7 hari ke depan; data dua bulan boleh tumpang tindih.
export function agendaDekat(items, hariIni) {
  const t = new Date(`${hariIni}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 7);
  const batas = t.toISOString().slice(0, 10);
  return [...new Map(items.map((a) => [a.id, a])).values()]
    .filter((a) => a.tanggal_selesai >= hariIni && a.tanggal_mulai <= batas)
    .sort((a, b) => `${a.tanggal_mulai}${a.jam_mulai}`.localeCompare(`${b.tanggal_mulai}${b.jam_mulai}`));
}
