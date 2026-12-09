import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { apiRequest } from '../../api/client.js';
import { ErrorBanner, SkeletonTable, StatusNotice } from '../../components/Feedback.jsx';
import { formatTanggalJam } from '../../lib/format.js';

const DAFTAR = [
  ['dokumen', 'Kategori Bank Dokumen'],
  ['regulasi', 'Kategori Pustaka Regulasi'],
  ['kontak', 'Kategori Buku Kontak']
];

const JENIS_DATA = { surat: 'Surat', agenda: 'Agenda', kegiatan: 'Kegiatan', dokumen: 'Dokumen', regulasi: 'Regulasi', kontak: 'Kontak' };

// Satu kategori per baris.
function FormUmum({ awal }) {
  const [mb, setMb] = useState(String(awal.max_upload_mb));
  const [teks, setTeks] = useState(() => Object.fromEntries(DAFTAR.map(([k]) => [k, awal.kategori[k].join('\n')])));
  const [kabar, setKabar] = useState('');
  const [galat, setGalat] = useState('');
  const [menyimpan, setMenyimpan] = useState(false);

  async function simpan(e) {
    e.preventDefault();
    setMenyimpan(true);
    setGalat('');
    setKabar('');
    const kategori = Object.fromEntries(DAFTAR.map(([k]) => [k, teks[k].split('\n').map((x) => x.trim()).filter(Boolean)]));
    try {
      await apiRequest('pengaturanumum.save', { max_upload_mb: Number(mb), kategori });
      setKabar('Pengaturan disimpan.');
    } catch (err) {
      setGalat(err.message || 'Gagal menyimpan.');
    }
    setMenyimpan(false);
  }

  return (
    <form className="panel" onSubmit={simpan}>
      <div className="panel-header">
        <h2 className="panel-title">Kategori dan ukuran file</h2>
        <button type="submit" className="btn btn-primary btn-sm" disabled={menyimpan}>
          {menyimpan ? 'Menyimpan…' : 'Simpan'}
        </button>
      </div>
      <div className="panel-body">
        <ErrorBanner message={galat} />
        <StatusNotice message={kabar} onClose={() => setKabar('')} />
        <div className="atur-kategori">
          {DAFTAR.map(([k, label]) => (
            <div key={k} className="form-field">
              <label htmlFor={`atur-${k}`} className="form-label">{label}</label>
              <textarea id={`atur-${k}`} className="form-textarea" rows={9} disabled={menyimpan}
                value={teks[k]} onChange={(e) => setTeks((t) => ({ ...t, [k]: e.target.value }))} />
              <span className="form-hint">Satu kategori per baris.</span>
            </div>
          ))}
        </div>
        <div className="form-field atur-ukuran">
          <label htmlFor="atur-mb" className="form-label">Ukuran file maksimal (MB)</label>
          <input id="atur-mb" type="number" min="1" max="25" step="1" required className="form-input" disabled={menyimpan}
            value={mb} onChange={(e) => setMb(e.target.value)} />
        </div>
      </div>
    </form>
  );
}

function DataTerhapus() {
  const [items, setItems] = useState(null);
  const [galat, setGalat] = useState('');
  const [kabar, setKabar] = useState('');
  const [sibuk, setSibuk] = useState('');

  const muat = useCallback(async () => {
    try {
      setItems((await apiRequest('sampah.list')).items);
    } catch (err) {
      setGalat(err.message || 'Gagal memuat data terhapus.');
    }
  }, []);

  useEffect(() => { muat(); }, [muat]);

  async function pulihkan(item) {
    setSibuk(item.id);
    setGalat('');
    setKabar('');
    try {
      await apiRequest('sampah.pulihkan', { jenis: item.jenis, id: item.id });
      setKabar(`"${item.judul}" dipulihkan. Filenya bisa dibuka lagi setelah dirapikan otomatis (paling lama 1 jam).`);
      await muat();
    } catch (err) {
      setGalat(err.message || 'Gagal memulihkan.');
    }
    setSibuk('');
  }

  return (
    <section className="panel" aria-labelledby="terhapus-title">
      <div className="panel-header">
        <h2 id="terhapus-title" className="panel-title">Data terhapus</h2>
      </div>
      <ErrorBanner message={galat} onRetry={() => { setGalat(''); muat(); }} />
      <StatusNotice message={kabar} onClose={() => setKabar('')} />
      {!items ? (
        !galat && <SkeletonTable rows={3} cols={4} />
      ) : !items.length ? (
        <p className="panel-body form-hint">Tidak ada data yang terhapus.</p>
      ) : (
        <table className="data-table tabel-kartu">
          <thead>
            <tr><th>Data</th><th>Jenis</th><th>Dihapus</th><th><span className="sr-only">Aksi</span></th></tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td className="log-isi">{i.judul}</td>
                <td>{JENIS_DATA[i.jenis]}</td>
                <td>{formatTanggalJam(i.dihapus_pada)}<span className="cell-sub">{i.dihapus_oleh}</span></td>
                <td className="cell-nowrap">
                  <button type="button" className="btn btn-secondary btn-sm" disabled={Boolean(sibuk)} onClick={() => pulihkan(i)}>
                    <RotateCcw size={14} aria-hidden="true" />
                    {sibuk === i.id ? 'Memulihkan…' : 'Pulihkan'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default function PengaturanPage() {
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState('');

  // Selalu diambil dari server: isian form tidak boleh berasal dari ingatan lama.
  const muat = useCallback(async () => {
    setGalat('');
    try {
      setData(await apiRequest('pengaturanumum.list'));
    } catch (err) {
      setGalat(err.message || 'Gagal memuat pengaturan.');
    }
  }, []);

  useEffect(() => { muat(); }, [muat]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Pengaturan</h1>
          <p className="page-subtitle">
            Daftar anggota dan peran diatur di <Link to="/anggota" className="table-link">Kelola Anggota</Link>; saldo cuti
            dan hari libur di <Link to="/absensi?tab=pengaturan" className="table-link">Pengaturan Absensi</Link>.
          </p>
        </div>
      </div>

      <ErrorBanner message={galat} onRetry={muat} />
      {data ? <FormUmum awal={data} /> : !galat && <section className="panel"><SkeletonTable rows={4} cols={3} /></section>}
      <DataTerhapus />
    </>
  );
}
