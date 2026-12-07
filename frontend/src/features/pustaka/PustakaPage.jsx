import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Contact, FolderOpen, Plus, Search } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { EmptyState, ErrorBanner, SkeletonTable } from '../../components/Feedback.jsx';
import { useSaatUnggahSelesai } from '../../components/StatusUnggah.jsx';
import { formatTanggalJam } from '../../lib/format.js';
import KontakAksi from './KontakAksi.jsx';
import PustakaDetail from './PustakaDetail.jsx';
import PustakaFormModal from './PustakaFormModal.jsx';
import { MODUL, saringPustaka, STATUS_REGULASI } from './modul.js';
import './pustaka.css';

const IKON = { dokumen: FolderOpen, regulasi: BookOpen, kontak: Contact };

// Kolom tabel setelah kolom judul.
const KOLOM = {
  dokumen: [
    ['Kategori', (i) => i.kategori],
    ['Versi', (i) => (i.files.length ? i.files.length : 'Belum ada file')],
    ['Diubah', (i) => formatTanggalJam(i.diubah_pada)]
  ],
  regulasi: [
    ['Kategori', (i) => i.kategori],
    ['Tahun', (i) => i.data.tahun || '-'],
    ['Status', (i) => <span className={STATUS_REGULASI[i.data.status]}>{i.data.status}</span>]
  ],
  kontak: [
    ['Instansi', (i) => i.data.instansi || '-'],
    ['Kategori', (i) => i.kategori],
    ['Hubungi', (i) => <KontakAksi kontak={i} />]
  ]
};

const keterangan = (i) => ({
  dokumen: i.data.deskripsi,
  regulasi: [i.data.nomor, i.data.diganti_oleh && `diganti oleh ${i.data.diganti_oleh}`].filter(Boolean).join(' · '),
  kontak: [i.data.jabatan, i.data.hp].filter(Boolean).join(' · ')
}[i.modul]);

export default function PustakaPage({ modul }) {
  const cfg = MODUL[modul];
  const [params, setParams] = useSearchParams();
  const buka = params.get('buka') || '';

  const [data, setData] = useState(() => dataTerakhir('pustaka.list', { modul }));
  const [galat, setGalat] = useState('');
  const [segar, setSegar] = useState(false); // sudah dimuat dari server, bukan dari ingatan
  const [saring, setSaring] = useState({ kategori: '', tahun: '', status: '', cari: '' });
  const [form, setForm] = useState(null); // 'baru' atau data yang diubah

  const muat = useCallback(async () => {
    setGalat('');
    try {
      setData(await apiRequest('pustaka.list', { modul }));
      setSegar(true);
    } catch (err) {
      setGalat(err.message || 'Gagal memuat data.');
    }
  }, [modul]);

  useEffect(() => { muat(); }, [muat]);
  useSaatUnggahSelesai(muat);

  const semua = data?.items || [];
  const items = saringPustaka(semua, saring);
  const terpilih = semua.find((i) => i.id === buka);
  const keDaftar = () => setParams({}, { replace: true });
  const ubahSaring = (kunci) => (e) => setSaring((s) => ({ ...s, [kunci]: e.target.value }));
  const unik = (daftar) => [...new Set(daftar.filter(Boolean))];

  const pilih = (kunci, label, kosong, nilai) => (
    <select className="filter-select" aria-label={label} value={saring[kunci]} onChange={ubahSaring(kunci)}>
      <option value="">{kosong}</option>
      {nilai.map((v) => <option key={v} value={v}>{v}</option>)}
    </select>
  );

  const modalForm = form && data && (
    <PustakaFormModal
      modul={modul}
      kategori={data.kategori}
      awal={form === 'baru' ? null : form}
      onClose={() => setForm(null)}
      onSaved={async (item) => {
        await muat();
        setForm(null);
        if (form === 'baru' && cfg.adaFile) setParams({ buka: item.id });
      }}
    />
  );

  if (terpilih) {
    return (
      <>
        <PustakaDetail
          item={terpilih}
          maxMb={data.max_upload_mb}
          onBack={keDaftar}
          onEdit={() => setForm(terpilih)}
          onChanged={muat}
          onDeleted={() => { keDaftar(); muat(); }}
        />
        {modalForm}
      </>
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{cfg.judul}</h1>
          <p className="page-subtitle">{cfg.keterangan}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setForm('baru')} disabled={!data}>
          <Plus size={16} aria-hidden="true" />
          Tambah {cfg.benda}
        </button>
      </div>

      <ErrorBanner message={galat} onRetry={muat} />
      {buka && segar && !terpilih && <ErrorBanner message="Data yang dicari sudah dihapus atau tidak ditemukan." />}

      <section className="panel">
        <div className="filter-bar">
          <div className="search-box">
            <Search size={15} aria-hidden="true" />
            <input type="search" className="search-input" placeholder={`Cari ${cfg.benda}...`} aria-label={`Cari ${cfg.benda}`}
              value={saring.cari} onChange={ubahSaring('cari')} />
          </div>
          {pilih('kategori', 'Saring kategori', 'Semua kategori',
            unik([...(data?.kategori || []), ...semua.map((i) => i.kategori)]))}
          {modul === 'regulasi' && pilih('tahun', 'Saring tahun', 'Semua tahun',
            unik(semua.map((i) => i.data.tahun)).sort().reverse())}
          {modul === 'regulasi' && pilih('status', 'Saring status', 'Semua status', Object.keys(STATUS_REGULASI))}
        </div>

        {!data ? (
          !galat && <SkeletonTable rows={4} cols={4} />
        ) : !items.length ? (
          <EmptyState icon={IKON[modul]} title={semua.length ? 'Tidak ada yang cocok' : `Belum ada ${cfg.benda}`}
            description={semua.length ? 'Ubah kata pencarian atau saringan.' : `Tambahkan ${cfg.benda} pertama lewat tombol di atas.`} />
        ) : (
          <table className="data-table tabel-kartu">
            <thead>
              <tr><th>{cfg.labelJudul}</th>{KOLOM[modul].map(([label]) => <th key={label}>{label}</th>)}</tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td className="pustaka-utama">
                    <Link to={`?buka=${i.id}`} className="table-link">{i.judul}</Link>
                    {keterangan(i) && <span className="cell-sub pustaka-ringkas">{keterangan(i)}</span>}
                  </td>
                  {KOLOM[modul].map(([label, isi]) => <td key={label} data-label={label}>{isi(i)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {modalForm}
    </>
  );
}
