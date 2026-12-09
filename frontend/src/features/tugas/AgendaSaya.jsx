import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { ErrorBanner } from '../../components/Feedback.jsx';
import { formatTanggal } from '../../lib/format.js';
import { jamKegiatan } from '../agenda/agendaUtil.js';

// Agenda yang menugaskan saya (rapat, ambil dana, dll). Orang lain tidak melihatnya di sini, tapi tetap di menu Agenda.
export default function AgendaSaya() {
  const [data, setData] = useState(() => dataTerakhir('agenda.tugas', {}));
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState('');

  const muat = useCallback(async () => {
    try {
      setData(await apiRequest('agenda.tugas', {}));
    } catch (err) {
      setGalat(err.message || 'Gagal memuat agenda.');
    }
  }, []);
  useEffect(() => { muat(); }, [muat]);

  async function ubah(item, selesai) {
    setSibuk(item.id);
    setGalat('');
    try {
      await apiRequest('agenda.selesai', { id: item.id, selesai });
      await muat();
    } catch (err) {
      setGalat(err.message || 'Gagal menyimpan status.');
    } finally {
      setSibuk('');
    }
  }

  const items = data?.items || [];
  if (!items.length && !galat) return null;

  return (
    <section className="panel" aria-labelledby="agenda-saya-title">
      <div className="panel-header">
        <h2 id="agenda-saya-title" className="panel-title">Dari Agenda</h2>
        <Link to="/agenda" className="btn btn-ghost btn-sm">Buka Agenda</Link>
      </div>
      <ErrorBanner message={galat} onRetry={muat} />
      <table className="data-table">
        <thead>
          <tr><th>Tanggal</th><th>Agenda</th><th>Tempat</th><th>Status</th><th><span className="sr-only">Aksi</span></th></tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td className="cell-nowrap">
                {formatTanggal(i.tanggal_mulai)}
                {i.tanggal_selesai !== i.tanggal_mulai && ` s.d. ${formatTanggal(i.tanggal_selesai)}`}
                <span className="cell-sub">{jamKegiatan(i)}</span>
              </td>
              <td><Link to={`/agenda/${i.id}`} className="table-link">{i.judul}</Link><span className="cell-sub">{i.jenis}</span></td>
              <td>{i.lokasi || '-'}</td>
              <td className="cell-nowrap">
                {i.selesai ? <span className="badge badge-terlaksana">Selesai</span>
                  : i.terlambat ? <span className="badge badge-terlambat">Terlambat</span>
                    : <span className="badge badge-belum">Belum</span>}
              </td>
              <td>
                {i.selesai ? (
                  <button type="button" className="btn btn-secondary btn-sm" disabled={sibuk === i.id} onClick={() => ubah(i, false)}>
                    <RotateCcw size={14} aria-hidden="true" />
                    Buka Kembali
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary btn-sm" disabled={sibuk === i.id} onClick={() => ubah(i, true)}>
                    <CheckCircle2 size={14} aria-hidden="true" />
                    Selesai
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
