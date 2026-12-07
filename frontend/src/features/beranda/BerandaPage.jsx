import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ErrorBanner, SkeletonTable } from '../../components/Feedback.jsx';
import { formatTanggal, todayWibYmd } from '../../lib/format.js';
import { geserBulan, jamKegiatan } from '../agenda/agendaUtil.js';
import { ABSENSI_STATUS_MAP } from '../absensi/absensiConstants.js';
import { agendaDekat, kehadiranHariIni, suratMingguIni } from './ringkasan.js';

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

// Tiap bagian memuat sendiri: satu yang gagal tidak mengosongkan seluruh Beranda.
function useData(action, payload) {
  const kunci = JSON.stringify(payload);
  const [state, setState] = useState(() => ({ data: dataTerakhir(action, payload), error: '' }));
  const urutan = useRef(0);

  const muat = useCallback(async () => {
    const nomor = ++urutan.current;
    const isi = JSON.parse(kunci);
    setState({ data: dataTerakhir(action, isi), error: '' });
    try {
      const data = await apiRequest(action, isi);
      if (nomor === urutan.current) setState({ data, error: '' });
    } catch (err) {
      if (nomor === urutan.current) setState((lama) => ({ ...lama, error: err.message || 'Gagal memuat data.' }));
    }
  }, [action, kunci]);

  useEffect(() => {
    muat();
  }, [muat]);

  return { ...state, muat };
}

function Angka({ to, label, nilai, bahaya }) {
  return (
    <Link to={to} className={bahaya && nilai > 0 ? 'ringkas-item ringkas-bahaya' : 'ringkas-item'}>
      <span className="ringkas-angka">{nilai ?? '–'}</span>
      <span>{label}</span>
    </Link>
  );
}

function Kinerja() {
  const hari = todayWibYmd();
  const tahunIni = Number(hari.slice(0, 4));
  const [periode, setPeriode] = useState({ tahun: tahunIni, bulan: Number(hari.slice(5, 7)) });
  const { data, error, muat } = useData('kinerja.list', periode);
  const items = data?.items || [];
  const terbanyak = Math.max(1, ...items.map((i) => i.aktif + i.selesai));
  const lebar = (n) => ({ width: `${(n / terbanyak) * 100}%` });
  const pilih = (kunci) => (e) => setPeriode((p) => ({ ...p, [kunci]: Number(e.target.value) }));

  return (
    <section className="panel" aria-labelledby="kinerja-title">
      <div className="panel-header">
        <h2 id="kinerja-title" className="panel-title">Rekap kinerja tim</h2>
        <div className="kinerja-filter">
          <select className="form-select" aria-label="Bulan" value={periode.bulan} onChange={pilih('bulan')}>
            <option value={0}>Sepanjang tahun</option>
            {NAMA_BULAN.map((nama, i) => (
              <option key={nama} value={i + 1}>{nama}</option>
            ))}
          </select>
          <select className="form-select" aria-label="Tahun" value={periode.tahun} onChange={pilih('tahun')}>
            {Array.from({ length: Math.max(1, tahunIni - 2025) }, (_, i) => tahunIni - i).map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={muat} />
      {!data ? (
        !error && <SkeletonTable rows={4} cols={5} />
      ) : (
        <>
          <p className="kinerja-legenda">
            <span><i className="seg-selesai" />Selesai</span>
            <span><i className="seg-jalan" />Berjalan</span>
            <span><i className="seg-telat" />Terlambat</span>
            <span className="form-hint">Dihitung dari disposisi yang dibuat pada periode ini.</span>
          </p>
          <table className="data-table kinerja-tabel">
            <thead>
              <tr>
                <th>Nama</th>
                <th className="kinerja-kolom-grafik">Perbandingan</th>
                <th>Aktif</th>
                <th>Terlambat</th>
                <th>Selesai</th>
                <th>Rata-rata selesai</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td className="cell-name">{i.nama}</td>
                  {/* Angkanya ada di kolom sebelah, jadi batang ini disembunyikan dari pembaca layar. */}
                  <td aria-hidden="true">
                    <div className="kinerja-batang">
                      {i.selesai > 0 && <span className="seg-selesai" style={lebar(i.selesai)} />}
                      {i.aktif - i.terlambat > 0 && <span className="seg-jalan" style={lebar(i.aktif - i.terlambat)} />}
                      {i.terlambat > 0 && <span className="seg-telat" style={lebar(i.terlambat)} />}
                    </div>
                  </td>
                  <td>{i.aktif}</td>
                  <td>{i.terlambat}</td>
                  <td>{i.selesai}</td>
                  <td className="cell-nowrap">
                    {i.rata_hari === null ? '-' : `${String(i.rata_hari).replace('.', ',')} hari`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

export default function BerandaPage() {
  const { user } = useAuth();
  const surat = useData('surat.list', { jenis: 'masuk' });
  const tugas = useData('tugas.list', {});
  const absensi = useData('absensi.list', { bulan: todayWibYmd().slice(0, 7) });

  const bulanIni = todayWibYmd().slice(0, 7);
  const agenda = useData('agenda.list', { bulan: bulanIni });
  const agendaLanjut = useData('agenda.list', { bulan: geserBulan(bulanIni, 1) });
  const dekat = agenda.data && agendaLanjut.data
    && agendaDekat([...agenda.data.items, ...agendaLanjut.data.items], todayWibYmd());

  const belumSelesai = tugas.data?.items.filter((t) => t.kelompok !== 'selesai');
  const jumlah = (kelompok) => belumSelesai?.filter((t) => t.kelompok === kelompok).length;
  const kehadiran = absensi.data && kehadiranHariIni(absensi.data);

  const hariIni = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta'
  }).format(new Date());

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Selamat datang, {user?.nama}</h1>
          <p className="page-subtitle">{hariIni}</p>
        </div>
        {user?.role === 'admin' && (
          <Link to="/anggota" className="btn btn-secondary">
            <Users size={16} aria-hidden="true" />
            Kelola Anggota
          </Link>
        )}
      </div>

      <div className="notice-stack">
        <ErrorBanner message={surat.error || tugas.error} onRetry={() => { surat.muat(); tugas.muat(); }} />
      </div>

      <div className="panel ringkas">
        <Angka to="/persuratan" label="Surat masuk minggu ini"
          nilai={surat.data && suratMingguIni(surat.data.items, surat.data.hari_ini)} />
        <Angka to="/tugas" label="Disposisi saya yang aktif" nilai={belumSelesai?.length} />
        <Angka to="/tugas" label="Mendekati deadline (≤ 3 hari)" nilai={jumlah('mendekati')} />
        <Angka to="/tugas" label="Terlambat" nilai={jumlah('terlambat')} bahaya />
      </div>

      <section className="panel" aria-labelledby="hadir-title">
        <div className="panel-header">
          <h2 id="hadir-title" className="panel-title">Siapa di mana hari ini</h2>
          <Link to="/absensi" className="table-link">Buka Absensi</Link>
        </div>
        <ErrorBanner message={absensi.error} onRetry={absensi.muat} />
        {!kehadiran ? (
          !absensi.error && <SkeletonTable rows={3} cols={2} />
        ) : (
          <ul className="hadir-list">
            {kehadiran.map((a) => (
              <li key={a.id}>
                <span className="hadir-nama">{a.nama}</span>
                {a.status ? (
                  <span className={ABSENSI_STATUS_MAP[a.status]?.badgeClass || 'badge'}>{a.status}</span>
                ) : (
                  <span className="badge badge-nonaktif">Belum diisi</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" aria-labelledby="dekat-title">
        <div className="panel-header">
          <h2 id="dekat-title" className="panel-title">Agenda 7 hari ke depan</h2>
          <Link to="/agenda" className="table-link">Buka Agenda</Link>
        </div>
        <ErrorBanner message={agenda.error || agendaLanjut.error} onRetry={() => { agenda.muat(); agendaLanjut.muat(); }} />
        {!dekat ? (
          !(agenda.error || agendaLanjut.error) && <SkeletonTable rows={2} cols={2} />
        ) : !dekat.length ? (
          <p className="panel-body form-hint">Tidak ada kegiatan dalam 7 hari ke depan.</p>
        ) : (
          <ul className="dekat-list">
            {dekat.map((a) => (
              <li key={a.id}>
                <span className="dekat-tanggal">{formatTanggal(a.tanggal_mulai)} {jamKegiatan(a)}</span>
                <Link to={`/agenda/${a.id}`} className="table-link">{a.judul}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Kinerja />
    </>
  );
}
