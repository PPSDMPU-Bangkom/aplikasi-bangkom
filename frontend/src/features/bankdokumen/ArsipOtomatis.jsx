import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Search } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { EmptyState, ErrorBanner, SkeletonTable } from '../../components/Feedback.jsx';
import { formatTanggal, formatUkuranFile } from '../../lib/format.js';
import FilePreviewModal from '../surat/FilePreviewModal.jsx';
import { perInduk, saringArsip, susunArsip, URUTAN_SUMBER } from './arsipUtil.js';

// Semua file dari Persuratan dan Kegiatan, otomatis. Mengunggah dan menghapus tetap di surat atau kegiatannya.
export default function ArsipOtomatis() {
  const [data, setData] = useState(() => dataTerakhir('arsip.list', {}));
  const [galat, setGalat] = useState('');
  const [saring, setSaring] = useState({ tahun: '', sumber: '', cari: '' });
  const [lihat, setLihat] = useState(null);

  const muat = useCallback(async () => {
    setGalat('');
    try {
      setData(await apiRequest('arsip.list', {}));
    } catch (err) {
      setGalat(err.message || 'Gagal memuat arsip.');
    }
  }, []);
  useEffect(() => { muat(); }, [muat]);

  const semua = data?.items || [];
  const items = saringArsip(semua, saring);
  const kelompok = susunArsip(items);
  const tahunAda = [...new Set(semua.map((i) => i.tahun))].sort((a, b) => b - a);
  const ubah = (kunci) => (e) => setSaring((s) => ({ ...s, [kunci]: e.target.value }));
  // Saat mencari atau menyaring, semua tahun dibuka; kalau tidak, hanya tahun terbaru.
  const bukaSemua = Boolean(saring.cari || saring.tahun || saring.sumber);

  return (
    <>
      <ErrorBanner message={galat} onRetry={muat} />
      <section className="panel">
        <div className="filter-bar">
          <div className="search-box">
            <Search size={15} aria-hidden="true" />
            <input type="search" className="search-input" placeholder="Cari nama file, surat, atau kegiatan..." aria-label="Cari arsip"
              value={saring.cari} onChange={ubah('cari')} />
          </div>
          <select className="filter-select" aria-label="Saring tahun" value={saring.tahun} onChange={ubah('tahun')}>
            <option value="">Semua tahun</option>
            {tahunAda.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select className="filter-select" aria-label="Saring sumber" value={saring.sumber} onChange={ubah('sumber')}>
            <option value="">Semua sumber</option>
            {URUTAN_SUMBER.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {!data ? (
          !galat && <SkeletonTable rows={5} cols={4} />
        ) : !items.length ? (
          <EmptyState icon={Archive} title={semua.length ? 'Tidak ada yang cocok' : 'Arsip masih kosong'}
            description={semua.length ? 'Ubah kata pencarian atau saringan.' : 'File dari Persuratan dan Kegiatan akan muncul di sini otomatis.'} />
        ) : kelompok.map((t, n) => (
          <details key={t.tahun} className="arsip-tahun" open={bukaSemua || n === 0}>
            <summary className="arsip-tahun-judul">{t.tahun} <span className="form-hint">({t.sumber.reduce((a, s) => a + s.items.length, 0)} file)</span></summary>
            {t.sumber.map((s) => (
              <div key={s.nama} className="arsip-sumber">
                <h3 className="agenda-subjudul">{s.nama} <span className="form-hint">({s.items.length})</span></h3>
                {perInduk(s.items).map((g) => (
                  <div key={g.tautan} className="arsip-grup">
                    <div className="arsip-grup-kepala">
                      <Link to={g.tautan} className="table-link">{g.induk || '-'}</Link>
                      <span className="form-hint">{g.tanggal ? formatTanggal(g.tanggal) : ''}</span>
                    </div>
                    <ul className="file-list">
                      {g.items.map((i) => (
                        <li key={i.id} className="file-row">
                          <div className="file-info">
                            <div>
                              <button type="button" className="table-link tombol-tautan file-name" onClick={() => setLihat(i)}>{i.nama}</button>
                              <div className="file-meta">{formatUkuranFile(i.ukuran)}</div>
                            </div>
                          </div>
                          {i.sub && <span className="badge arsip-jenis">{i.sub}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ))}
          </details>
        ))}
      </section>
      <FilePreviewModal file={lihat} onClose={() => setLihat(null)} />
    </>
  );
}
