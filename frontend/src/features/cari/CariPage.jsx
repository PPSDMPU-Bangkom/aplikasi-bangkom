import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { EmptyState, ErrorBanner, SkeletonTable } from '../../components/Feedback.jsx';
import { formatTanggal } from '../../lib/format.js';
import KotakCari from './KotakCari.jsx';

// Urutan kelompok hasil.
const JENIS = ['Surat', 'Kegiatan', 'Dokumen', 'Regulasi', 'Kontak', 'Agenda'];

export default function CariPage() {
  const [params] = useSearchParams();
  const q = (params.get('q') || '').trim();
  const cukup = q.length >= 2;
  const [hasil, setHasil] = useState({ q: '', items: null, galat: '' });

  const muat = useCallback(async () => {
    if (!cukup) return;
    setHasil({ q, items: dataTerakhir('cari.list', { q })?.items || null, galat: '' });
    try {
      const data = await apiRequest('cari.list', { q });
      // Jawaban untuk kata kunci lama diabaikan.
      setHasil((h) => (h.q === q ? { q, items: data.items, galat: '' } : h));
    } catch (err) {
      setHasil((h) => (h.q === q ? { ...h, galat: err.message || 'Gagal mencari.' } : h));
    }
  }, [q, cukup]);

  useEffect(() => { muat(); }, [muat]);

  const items = hasil.q === q ? hasil.items : null;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Pencarian</h1>
          <p className="page-subtitle">Surat, kegiatan, dokumen, regulasi, kontak, dan agenda.</p>
        </div>
      </div>

      <KotakCari key={q} awal={q} autoFocus={!q} />
      <ErrorBanner message={cukup && hasil.galat} onRetry={muat} />

      {!cukup ? (
        <p className="form-hint">Ketik minimal 2 huruf lalu tekan Enter.</p>
      ) : !items ? (
        !hasil.galat && <section className="panel"><SkeletonTable rows={4} cols={2} /></section>
      ) : !items.length ? (
        <section className="panel">
          <EmptyState icon={Search} title="Tidak ditemukan" description={`Tidak ada data yang memuat "${q}".`} />
        </section>
      ) : (
        JENIS.map((jenis) => {
          const kelompok = items.filter((i) => i.jenis === jenis);
          return kelompok.length > 0 && (
            <section key={jenis} className="panel">
              <div className="panel-header">
                <h2 className="panel-title">{jenis}</h2>
                {kelompok.length >= 10 && <span className="form-hint">10 teratas</span>}
              </div>
              <ul className="dekat-list">
                {kelompok.map((i) => (
                  <li key={i.tautan}>
                    <Link to={i.tautan} className="table-link">{i.judul}</Link>
                    <span className="form-hint">{jenis === 'Agenda' || jenis === 'Kegiatan' ? formatTanggal(i.info) : i.info}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </>
  );
}
