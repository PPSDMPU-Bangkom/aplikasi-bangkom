import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { EmptyState, ErrorBanner, SkeletonTable } from '../../components/Feedback.jsx';
import { formatTanggal, todayWibYmd } from '../../lib/format.js';
import AgendaFormModal from './AgendaFormModal.jsx';
import { geserBulan, jamKegiatan, JENIS_AGENDA, kisiBulan, padaTanggal, saringAgenda } from './agendaUtil.js';
import './agenda.css';

const HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const namaBulan = (bulan) => new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  .format(new Date(`${bulan}-01T00:00:00Z`));

function Kalender({ bulan, items }) {
  const hariIni = todayWibYmd();
  return (
    <div className="agenda-kalender-gulir">
      <table className="agenda-kalender">
        <thead>
          <tr>{HARI.map((h) => <th key={h} scope="col">{h}</th>)}</tr>
        </thead>
        <tbody>
          {kisiBulan(bulan).map((minggu, i) => (
            <tr key={i}>
              {minggu.map((ymd, j) => (
                <td key={ymd || j} className={ymd === hariIni ? 'hari-ini' : undefined}>
                  {ymd && <span className="agenda-tgl">{Number(ymd.slice(8))}</span>}
                  {ymd && padaTanggal(items, ymd).map((a) => (
                    <Link key={a.id} to={`/agenda/${a.id}`} className="agenda-chip" title={`${a.judul} ${jamKegiatan(a)}`}>
                      {a.jam_mulai && <span>{a.jam_mulai} </span>}{a.judul}
                    </Link>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AgendaPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const bulan = /^20\d\d-(0[1-9]|1[0-2])$/.test(params.get('bulan') || '') ? params.get('bulan') : todayWibYmd().slice(0, 7);
  const tampilan = params.get('tampilan') === 'kalender' ? 'kalender' : 'daftar';
  const atur = (kunci, nilai) => setParams((p) => { p.set(kunci, nilai); return p; }, { replace: true });

  const [data, setData] = useState(() => dataTerakhir('agenda.list', { bulan }));
  const [galat, setGalat] = useState('');
  const [jenis, setJenis] = useState('');
  const [cari, setCari] = useState('');
  const [formBuka, setFormBuka] = useState(false);
  const urutan = useRef(0);

  const muat = useCallback(async () => {
    const nomor = ++urutan.current;
    setData(dataTerakhir('agenda.list', { bulan }));
    setGalat('');
    try {
      const hasil = await apiRequest('agenda.list', { bulan });
      if (nomor === urutan.current) setData(hasil);
    } catch (err) {
      if (nomor === urutan.current) setGalat(err.message || 'Gagal memuat agenda.');
    }
  }, [bulan]);

  useEffect(() => { muat(); }, [muat]);

  const items = saringAgenda(data?.items || [], { jenis, cari });

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Agenda &amp; Notulen</h1>
          <p className="page-subtitle">Rencana dan penugasan Bangkom ke depan. Semua anggota bisa melihat; yang ditugaskan juga muncul di Tugas Saya.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setFormBuka(true)}>
          <Plus size={16} aria-hidden="true" />
          Tambah agenda
        </button>
      </div>

      <ErrorBanner message={galat} onRetry={muat} />

      <section className="panel">
        <div className="panel-header agenda-bulan">
          <div className="agenda-bulan-nav">
            <button type="button" className="btn btn-secondary btn-sm" aria-label="Bulan sebelumnya" onClick={() => atur('bulan', geserBulan(bulan, -1))}>
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <h2 className="panel-title" aria-live="polite">{namaBulan(bulan)}</h2>
            <button type="button" className="btn btn-secondary btn-sm" aria-label="Bulan berikutnya" onClick={() => atur('bulan', geserBulan(bulan, 1))}>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="view-toggle" role="group" aria-label="Tampilan agenda">
            {['daftar', 'kalender'].map((t) => (
              <button key={t} type="button" aria-pressed={tampilan === t}
                className={tampilan === t ? 'view-toggle-btn active' : 'view-toggle-btn'} onClick={() => atur('tampilan', t)}>
                {t === 'daftar' ? 'Daftar' : 'Kalender'}
              </button>
            ))}
          </div>
        </div>

        <div className="filter-bar">
          <div className="search-box">
            <Search size={15} aria-hidden="true" />
            <input type="search" className="search-input" placeholder="Cari judul atau tempat..." aria-label="Cari agenda"
              value={cari} onChange={(e) => setCari(e.target.value)} />
          </div>
          <select className="filter-select" aria-label="Saring jenis" value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="">Semua jenis</option>
            {JENIS_AGENDA.map((j) => <option key={j} value={j}>{j}</option>)}
          </select>
        </div>

        {!data ? (
          !galat && <SkeletonTable rows={4} cols={4} />
        ) : tampilan === 'kalender' ? (
          <Kalender bulan={bulan} items={items} />
        ) : !items.length ? (
          <EmptyState icon={CalendarDays} title="Tidak ada agenda"
            description={data.items.length ? 'Tidak ada yang cocok dengan saringan.' : `Belum ada agenda pada ${namaBulan(bulan)}.`} />
        ) : (
          <table className="data-table">
            <thead>
              <tr><th>Tanggal</th><th>Agenda</th><th>Jenis</th><th>Tempat</th><th>Ditugaskan</th></tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id}>
                  <td className="cell-nowrap">
                    {formatTanggal(a.tanggal_mulai)}
                    {a.tanggal_selesai !== a.tanggal_mulai && ` s.d. ${formatTanggal(a.tanggal_selesai)}`}
                    <span className="form-hint agenda-jam">{jamKegiatan(a)}</span>
                  </td>
                  <td><Link to={`/agenda/${a.id}`} className="table-link">{a.judul}</Link></td>
                  <td>{a.jenis}</td>
                  <td className="agenda-tempat">{a.lokasi || '-'}</td>
                  <td>{a.peserta.map((p) => p.nama).join(', ') || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {formBuka && (
        <AgendaFormModal
          onClose={() => setFormBuka(false)}
          onSaved={(item) => navigate(`/agenda/${item.id}`, { state: { baruDisimpan: true } })}
        />
      )}
    </>
  );
}
