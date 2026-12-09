import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Files, Plus, Search } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { EmptyState, ErrorBanner, SkeletonTable } from '../../components/Feedback.jsx';
import { formatTanggal, todayWibYmd } from '../../lib/format.js';
import KegiatanFormModal from './KegiatanFormModal.jsx';
import { JENIS_KEGIATAN, saringKegiatan, tahunKegiatan } from './kegiatanUtil.js';
import '../agenda/agenda.css';

export default function KegiatanPage() {
  const navigate = useNavigate();
  const tahunIni = todayWibYmd().slice(0, 4);
  const [data, setData] = useState(() => dataTerakhir('kegiatan.list', {}));
  const [galat, setGalat] = useState('');
  const [tahun, setTahun] = useState(tahunIni);
  const [jenis, setJenis] = useState('');
  const [cari, setCari] = useState('');
  const [formBuka, setFormBuka] = useState(false);

  const muat = useCallback(async () => {
    setGalat('');
    try {
      setData(await apiRequest('kegiatan.list', {}));
    } catch (err) {
      setGalat(err.message || 'Gagal memuat kegiatan.');
    }
  }, []);
  useEffect(() => { muat(); }, [muat]);

  const semua = data?.items || [];
  const items = saringKegiatan(semua, { tahun, jenis, cari });

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Kegiatan</h1>
          <p className="page-subtitle">Kegiatan yang diselenggarakan Bangkom, lengkap dengan daftar hadir, tanda terima, dan dokumentasinya.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setFormBuka(true)}>
          <Plus size={16} aria-hidden="true" />
          Tambah kegiatan
        </button>
      </div>

      <ErrorBanner message={galat} onRetry={muat} />

      <section className="panel">
        <div className="filter-bar">
          <div className="search-box">
            <Search size={15} aria-hidden="true" />
            <input type="search" className="search-input" placeholder="Cari nama, tempat, atau asal peserta..." aria-label="Cari kegiatan"
              value={cari} onChange={(e) => setCari(e.target.value)} />
          </div>
          <select className="filter-select" aria-label="Saring tahun" value={tahun} onChange={(e) => setTahun(e.target.value)}>
            <option value="">Semua tahun</option>
            {tahunKegiatan(semua, tahunIni).map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select className="filter-select" aria-label="Saring jenis" value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="">Semua jenis</option>
            {JENIS_KEGIATAN.map((j) => <option key={j} value={j}>{j}</option>)}
          </select>
        </div>

        {!data ? (
          !galat && <SkeletonTable rows={4} cols={5} />
        ) : !items.length ? (
          <EmptyState icon={Files} title="Tidak ada kegiatan"
            description={semua.length ? 'Tidak ada yang cocok dengan saringan.' : 'Belum ada kegiatan. Tambahkan kegiatan pertama.'} />
        ) : (
          <table className="data-table">
            <thead>
              <tr><th>Tanggal</th><th>Kegiatan</th><th>Jenis</th><th>Tempat</th><th>Peserta</th><th>File</th></tr>
            </thead>
            <tbody>
              {items.map((k) => (
                <tr key={k.id}>
                  <td className="cell-nowrap">
                    {formatTanggal(k.tanggal_mulai)}
                    {k.tanggal_selesai !== k.tanggal_mulai && ` s.d. ${formatTanggal(k.tanggal_selesai)}`}
                  </td>
                  <td><Link to={`/kegiatan/${k.id}`} className="table-link">{k.nama}</Link></td>
                  <td>{k.jenis}</td>
                  <td className="agenda-tempat">{k.tempat || '-'}</td>
                  <td>{k.jumlah_peserta ?? '-'}{k.asal_peserta && <span className="cell-sub">{k.asal_peserta}</span>}</td>
                  <td>{k.jumlah_file}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {formBuka && (
        <KegiatanFormModal onClose={() => setFormBuka(false)} onSaved={(item) => navigate(`/kegiatan/${item.id}`)} />
      )}
    </>
  );
}
