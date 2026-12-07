// Hitungan Beranda dari data yang sudah disediakan server. Tanggal berupa teks YYYY-MM-DD (WIB).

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

export function kehadiranHariIni({ anggota = [], items = [], hari_ini }) {
  const status = new Map(items.filter((i) => i.tanggal === hari_ini).map((i) => [i.user_id, i.status]));
  return anggota.filter((a) => a.aktif).map((a) => ({ id: a.id, nama: a.nama, status: status.get(a.id) || '' }));
}
