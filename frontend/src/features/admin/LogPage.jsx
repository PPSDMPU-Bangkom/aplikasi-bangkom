import React, { useCallback, useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { EmptyState, ErrorBanner, SkeletonTable } from '../../components/Feedback.jsx';
import { formatTanggalJam } from '../../lib/format.js';

export default function LogPage() {
  const [halaman, setHalaman] = useState(1);
  const [data, setData] = useState(() => dataTerakhir('log.list', { halaman: 1 }));
  const [galat, setGalat] = useState('');

  const muat = useCallback(async () => {
    setGalat('');
    try {
      setData(await apiRequest('log.list', { halaman }));
    } catch (err) {
      setGalat(err.message || 'Gagal memuat log.');
    }
  }, [halaman]);

  useEffect(() => { muat(); }, [muat]);

  const memuat = data?.halaman !== halaman && !galat;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Log Aktivitas</h1>
          <p className="page-subtitle">Siapa melakukan apa, terbaru di atas.</p>
        </div>
      </div>

      <ErrorBanner message={galat} onRetry={muat} />

      <section className="panel" aria-busy={memuat}>
        {!data ? (
          !galat && <SkeletonTable rows={8} cols={3} />
        ) : !data.items.length ? (
          <EmptyState icon={History} title="Belum ada aktivitas" description="Catatan muncul setelah ada yang memakai aplikasi." />
        ) : (
          <table className="data-table tabel-kartu">
            <thead>
              <tr><th>Waktu</th><th>Anggota</th><th>Aktivitas</th></tr>
            </thead>
            <tbody>
              {data.items.map((l) => (
                <tr key={l.id}>
                  <td className="cell-nowrap">{formatTanggalJam(l.waktu)}</td>
                  <td>{l.nama || '-'}</td>
                  <td className="log-isi">{l.ringkasan}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {data && (halaman > 1 || data.ada_lagi) && (
        <nav className="log-halaman" aria-label="Halaman log">
          <button type="button" className="btn btn-secondary btn-sm" disabled={halaman === 1 || memuat}
            onClick={() => setHalaman(halaman - 1)}>Lebih baru</button>
          <span className="form-hint">Halaman {halaman}</span>
          <button type="button" className="btn btn-secondary btn-sm" disabled={!data.ada_lagi || memuat}
            onClick={() => setHalaman(halaman + 1)}>Lebih lama</button>
        </nav>
      )}
    </>
  );
}
