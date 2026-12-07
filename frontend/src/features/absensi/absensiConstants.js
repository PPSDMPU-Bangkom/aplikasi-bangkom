/**
 * Konstanta status, singkatan, warna, dan pembantu kalender untuk modul Absensi.
 */

export const ABSENSI_STATUS_LIST = [
  { key: 'WFO', label: 'WFO', short: 'WFO', badgeClass: 'badge badge-wfo', cellClass: 'abs-cell-wfo' },
  { key: 'WFH', label: 'WFH', short: 'WFH', badgeClass: 'badge badge-wfh', cellClass: 'abs-cell-wfh' },
  { key: 'Cuti', label: 'Cuti', short: 'CT', badgeClass: 'badge badge-cuti', cellClass: 'abs-cell-cuti' },
  { key: 'Sakit', label: 'Sakit', short: 'SKT', badgeClass: 'badge badge-sakit', cellClass: 'abs-cell-sakit' },
  { key: 'Dinas Luar', label: 'Dinas Luar / Perjadin', short: 'DL', badgeClass: 'badge badge-dl', cellClass: 'abs-cell-dl' },
  { key: 'Tugas Belajar', label: 'Tugas Belajar', short: 'TB', badgeClass: 'badge badge-tb', cellClass: 'abs-cell-tb' }
];

export const ABSENSI_STATUS_MAP = ABSENSI_STATUS_LIST.reduce((acc, item) => {
  acc[item.key] = item;
  return acc;
}, {});

export const JENIS_CUTI_OPTIONS = [
  'Tahunan',
  'Besar',
  'Sakit',
  'Melahirkan',
  'Alasan Penting',
  'Di Luar Tanggungan Negara'
];

export const STATUS_BOLEH_LIBUR = ['Dinas Luar', 'Tugas Belajar'];

export const HARI_MINGGU_OPTIONS = [
  { value: 1, label: 'Senin', short: 'Sen' },
  { value: 2, label: 'Selasa', short: 'Sel' },
  { value: 3, label: 'Rabu', short: 'Rab' },
  { value: 4, label: 'Kamis', short: 'Kam' },
  { value: 5, label: 'Jumat', short: 'Jum' },
  { value: 6, label: 'Sabtu', short: 'Sab' },
  { value: 0, label: 'Minggu', short: 'Min' }
];

const NAMA_HARI_SINGKAT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const NAMA_HARI_PENUH = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export function getStatusInfo(status) {
  return ABSENSI_STATUS_MAP[status] || {
    key: '',
    label: 'Belum diisi',
    short: '-',
    badgeClass: 'badge badge-belum',
    cellClass: 'abs-cell-kosong'
  };
}

export function formatBulanLabel(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) {
    return ym || '';
  }
  const [y, m] = ym.split('-');
  return `${NAMA_BULAN[Number(m) - 1]} ${y}`;
}

export function shiftBulan(ym, deltaMonths) {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  return `${ny}-${nm}`;
}

/**
 * Menghasilkan seluruh hari dalam satu bulan (YYYY-MM) beserta info hari kerja/libur.
 */
export function buildMonthDays(ym, hariLiburList = []) {
  const [year, month] = ym.split('-').map(Number);
  const liburMap = {};
  for (const hl of hariLiburList) {
    liburMap[hl.tanggal] = hl;
  }

  const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days = [];
  for (let d = 1; d <= totalDays; d += 1) {
    const dd = String(d).padStart(2, '0');
    const ymd = `${ym}-${dd}`;
    const dow = new Date(Date.UTC(year, month - 1, d)).getUTCDay();
    const isWeekend = dow === 0 || dow === 6;
    const libur = liburMap[ymd] || null;
    const isWorkingDay = !isWeekend && !libur;

    days.push({
      day: d,
      ymd,
      dow,
      hariSingkat: NAMA_HARI_SINGKAT[dow],
      hariPenuh: NAMA_HARI_PENUH[dow],
      isWeekend,
      libur,
      isHoliday: Boolean(libur),
      isWorkingDay
    });
  }
  return days;
}

/**
 * Mengelompokkan hari-hari dalam satu bulan ke minggu (Senin -> Minggu) untuk
 * tampilan grid kalender bulanan.
 */
export function buildCalendarWeeks(days) {
  if (!days || days.length === 0) {
    return [];
  }
  const weeks = [];
  let currentWeek = [];
  // Offset dimulai dari Senin (1 -> 0, ..., Sabtu 6 -> 5, Minggu 0 -> 6).
  const firstOffset = (days[0].dow + 6) % 7;
  for (let i = 0; i < firstOffset; i += 1) {
    currentWeek.push(null);
  }
  for (const day of days) {
    currentWeek.push(day);
    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  }
  if (currentWeek.length > 0) {
    while (currentWeek.length < 7) {
      currentWeek.push(null);
    }
    weeks.push(currentWeek);
  }
  return weeks;
}

/**
 * Memasukkan baris hasil simpan ke daftar bulan yang sedang tampil.
 */
export function gabungItems(lama, baru, bulan, bukti) {
  const peta = new Map(lama.map((x) => [x.id, x]));
  for (const item of baru) {
    if (String(item.tanggal).startsWith(bulan)) {
      peta.set(item.id, bukti ? { ...item, bukti } : item);
    }
  }
  return Array.from(peta.values());
}
