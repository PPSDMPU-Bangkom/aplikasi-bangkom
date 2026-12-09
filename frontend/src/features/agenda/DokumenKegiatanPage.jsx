import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Files, Search } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { EmptyState, ErrorBanner, SkeletonTable } from '../../components/Feedback.jsx';
import { useSaatUnggahSelesai } from '../../components/StatusUnggah.jsx';
import { formatTanggal, formatUkuranFile } from '../../lib/format.js';
import FilePreviewModal from '../surat/FilePreviewModal.jsx';
import { KATEGORI_DOKUMEN } from './agendaUtil.js';
import './agenda.css';

// Semua file dari semua kegiatan dalam satu daftar. Mengunggah dan menghapus tetap dari halaman kegiatannya.
export default function DokumenKegiatanPage() {
  const [data, setData] = useState(() => dataTerakhir('dokumenkegiatan.list', {}));
  const [galat, setGalat] = useState('');
  const [kategori, setKategori] = useState('');
  const [cari, setCari] = useState('');
  const [lihat, setLihat] = useState(null);

  const muat = useCallback(async () => {
    setGalat('');
    try {
      setData(await apiRequest('dokumenkegiatan.list', {}));
    } catch (err) {
      setGalat(err.message || 'Gagal memuat dokumen kegiatan.');
    }
  }, []);

  useEffect(() => { muat(); }, [muat]);
  useSaatUnggahSelesai(muat);

  const kata = cari.trim().toLowerCase();
  const items = (data?.items || []).filter((i) => (!kategori || i.kategori === kategori)
    && (!kata || `${i.nama} ${i.judul}`.toLowerCase().includes(kata)));

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dokumen Kegiatan</h1>
          <p className="page-subtitle">Notulen, daftar hadir, tanda terima, dan dokumentasi dari semua kegiatan. Unggah lewat halaman kegiatannya di menu Agenda.</p>
        </div>
      </div>

      <ErrorBanner message={galat} onRetry={muat} />

      <section className="panel">
        <div className="filter-bar">
          <div className="search-box">
            <Search size={15} aria-hidden="true" />
            <input type="search" className="search-input" placeholder="Cari nama file atau kegiatan..." aria-label="Cari dokumen kegiatan"
              value={cari} onChange={(e) => setCari(e.target.value)} />
          </div>
          <select className="filter-select" aria-label="Saring jenis dokumen" value={kategori} onChange={(e) => setKategori(e.target.value)}>
            <option value="">Semua jenis</option>
            {KATEGORI_DOKUMEN.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </div>

        {!data ? (
          !galat && <SkeletonTable rows={5} cols={5} />
        ) : !items.length ? (
          <EmptyState icon={Files} title="Tidak ada dokumen"
            description={data.items.length ? 'Tidak ada yang cocok dengan saringan.' : 'Belum ada file yang diunggah ke kegiatan.'} />
        ) : (
          <table className="data-table">
            <thead>
              <tr><th>Jenis</th><th>File</th><th>Kegiatan</th><th>Tanggal</th><th>Diunggah oleh</th></tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td className="cell-nowrap">{i.kategori}</td>
                  <td>
                    <button type="button" className="table-link" onClick={() => setLihat(i)}>{i.nama}</button>
                    <span className="form-hint agenda-jam">{formatUkuranFile(i.ukuran)}</span>
                  </td>
                  <td><Link to={`/agenda/${i.agenda_id}`} className="table-link">{i.judul}</Link></td>
                  <td className="cell-nowrap">{formatTanggal(i.tanggal)}</td>
                  <td>{i.oleh_nama || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <FilePreviewModal file={lihat} onClose={() => setLihat(null)} />
    </>
  );
}
