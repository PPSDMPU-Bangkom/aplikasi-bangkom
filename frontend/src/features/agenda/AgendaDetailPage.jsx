import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, Pencil, Trash2, Upload } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ConfirmDialog, ErrorBanner, SkeletonTable, StatusNotice } from '../../components/Feedback.jsx';
import FileButton from '../../components/FileButton.jsx';
import { useAntrean, useSaatUnggahSelesai } from '../../components/StatusUnggah.jsx';
import { antrean } from '../../lib/antreanUnggah.js';
import { formatTanggal, formatUkuranFile, validateClientFile } from '../../lib/format.js';
import FilePreviewModal from '../surat/FilePreviewModal.jsx';
import AgendaFormModal from './AgendaFormModal.jsx';
import { jamKegiatan, KATEGORI_DOKUMEN, kategoriFile, tautanSah } from './agendaUtil.js';
import './agenda.css';

function Notulen({ item, onSaved }) {
  const [draf, setDraf] = useState(null); // null = tidak sedang mengubah
  const [galat, setGalat] = useState('');
  const [menyimpan, setMenyimpan] = useState(false);

  async function simpan(e) {
    e.preventDefault();
    setMenyimpan(true);
    setGalat('');
    try {
      const hasil = await apiRequest('agenda.simpanNotulen', { id: item.id, isi: draf.isi, versi: draf.versi });
      onSaved(hasil.item);
      setDraf(null);
    } catch (err) {
      setGalat(err.message || 'Gagal menyimpan notulen.');
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="notulen-title">
      <div className="panel-header">
        <h2 id="notulen-title" className="panel-title">Notulen</h2>
        {!draf && (
          // Versi diambil saat mulai mengubah, supaya tulisan orang lain tidak tertimpa.
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDraf({ isi: item.notulen, versi: item.notulen_versi })}>
            <Pencil size={14} aria-hidden="true" />
            {item.notulen ? 'Ubah' : 'Tulis notulen'}
          </button>
        )}
      </div>
      <div className="panel-body">
        {draf ? (
          <form onSubmit={simpan}>
            <ErrorBanner message={galat} />
            <textarea className="form-textarea agenda-notulen-input" aria-label="Isi notulen" rows={12} maxLength={20000} autoFocus
              value={draf.isi} onChange={(e) => setDraf({ ...draf, isi: e.target.value })} disabled={menyimpan} />
            <div className="agenda-aksi">
              <button type="submit" className="btn btn-primary btn-sm" disabled={menyimpan}>{menyimpan ? 'Menyimpan…' : 'Simpan notulen'}</button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={menyimpan} onClick={() => { setDraf(null); setGalat(''); }}>Batal</button>
            </div>
          </form>
        ) : item.notulen ? (
          <>
            <p className="agenda-teks">{item.notulen}</p>
            <p className="form-hint">Terakhir diubah {item.notulen_oleh}, {formatTanggal(item.notulen_versi)}.</p>
          </>
        ) : (
          <p className="form-hint">Belum ada notulen.</p>
        )}
      </div>
    </section>
  );
}

export default function AgendaDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState(() => dataTerakhir('agenda.detail', { id }));
  const [galat, setGalat] = useState('');
  const [kabar, setKabar] = useState(null);
  const [formBuka, setFormBuka] = useState(false);
  const [lihat, setLihat] = useState(null);
  const [tanya, setTanya] = useState(null); // 'hapus' | 'dinas' | objek file
  const [sibuk, setSibuk] = useState(false);
  const { antre } = useAntrean();
  const [kategori, setKategori] = useState('Dokumentasi'); // jenis untuk file yang akan diunggah

  const muat = useCallback(async () => {
    setGalat('');
    try {
      setData(await apiRequest('agenda.detail', { id }));
    } catch (err) {
      setGalat(err.message || 'Gagal memuat kegiatan.');
    }
  }, [id]);

  useEffect(() => { muat(); }, [muat]);
  useSaatUnggahSelesai(muat);

  const item = data?.item?.id === id ? data.item : null;
  // Admin mengisi absensi semua peserta; anggota hanya miliknya sendiri.
  const sasaranDinas = item?.luar_kantor
    ? item.peserta.filter((p) => user.role === 'admin' || p.id === user.id)
    : [];

  // Tawaran muncul sekali, tepat setelah kegiatan luar kantor baru disimpan.
  useEffect(() => {
    if (location.state?.baruDisimpan && sasaranDinas.length) {
      setTanya('dinas');
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location, navigate, sasaranDinas.length]);

  const terapkan = (baru) => setData((d) => ({ ...d, item: baru }));

  async function jalankan(kerja, gagal) {
    setSibuk(true);
    setGalat('');
    try {
      await kerja();
    } catch (err) {
      setGalat(err.message || gagal);
    } finally {
      setSibuk(false);
      setTanya(null);
    }
  }

  const hapusKegiatan = () => jalankan(async () => {
    await apiRequest('agenda.delete', { id });
    navigate('/agenda', { replace: true });
  }, 'Gagal menghapus kegiatan.');

  const hapusFile = () => jalankan(async () => {
    terapkan((await apiRequest('agenda.deleteFile', { id, file_id: tanya.id })).item);
  }, 'Gagal menghapus file.');

  const isiDinasLuar = () => jalankan(async () => {
    for (const p of sasaranDinas) {
      await apiRequest('absensi.save', {
        user_id: p.id, status: 'Dinas Luar', keterangan: `Agenda: ${item.judul}`,
        tanggal_mulai: item.tanggal_mulai, tanggal_selesai: item.tanggal_selesai
      });
    }
    setKabar({ type: 'success', message: 'Absensi "Dinas Luar" sudah diisi.' });
  }, 'Gagal mengisi absensi.');

  function pilihFile(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const salah = files.map((f) => validateClientFile(f, data.max_upload_mb)).find(Boolean);
    if (salah) {
      setGalat(salah);
      return;
    }
    if (files.length) {
      antrean.tambah({
        action: 'agenda.uploadFile', data: { agenda_id: id, kategori }, files,
        kunci: `agenda:${id}`, tempat: { ke: `/agenda/${id}`, teks: item.judul }
      });
    }
  }

  const kembali = (
    <Link to="/agenda" className="back-link">
      <ArrowLeft size={14} aria-hidden="true" />
      Kembali ke Agenda
    </Link>
  );

  if (!item) {
    return (
      <>
        {kembali}
        <ErrorBanner message={galat} onRetry={muat} />
        {!galat && <SkeletonTable rows={5} cols={2} />}
      </>
    );
  }

  const bolehHapus = user.role === 'admin' || item.created_by === user.id;
  const mengunggah = antre.filter((t) => t.kunci === `agenda:${id}`).length;

  const daftarFile = (judul, files) => files.length > 0 && (
    <>
      <h3 className="agenda-subjudul">{judul}</h3>
      <ul className="file-list">
        {files.map((f) => (
          <li key={f.id} className="file-row">
            <div className="file-info">
              <div>
                <div className="file-name" title={f.nama}>{f.nama}</div>
                <div className="file-meta">{formatUkuranFile(f.ukuran)}</div>
              </div>
            </div>
            <div className="file-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLihat(f)} aria-label={`Lihat ${f.nama}`}>
                <Eye size={14} aria-hidden="true" />
              </button>
              {(bolehHapus || f.oleh === user.id) && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTanya(f)} aria-label={`Hapus ${f.nama}`}>
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );

  return (
    <>
      {kembali}
      <div className="page-header">
        <div>
          <h1 className="page-title">{item.judul}</h1>
          <p className="page-subtitle">{item.jenis}{item.luar_kantor && ', di luar kantor'}</p>
        </div>
        <div className="agenda-aksi">
          {sasaranDinas.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={() => setTanya('dinas')}>Isi Dinas Luar</button>
          )}
          <button type="button" className="btn btn-secondary" onClick={() => setFormBuka(true)}>
            <Pencil size={14} aria-hidden="true" />
            Ubah
          </button>
          {bolehHapus && (
            <button type="button" className="btn btn-secondary" onClick={() => setTanya('hapus')}>
              <Trash2 size={14} aria-hidden="true" />
              Hapus
            </button>
          )}
        </div>
      </div>

      <ErrorBanner message={galat} onRetry={muat} />
      {kabar && <StatusNotice type={kabar.type} message={kabar.message} onClose={() => setKabar(null)} />}

      <section className="panel">
        <div className="panel-body">
          <dl className="agenda-info">
            <dt>Waktu</dt>
            <dd>
              {formatTanggal(item.tanggal_mulai)}
              {item.tanggal_selesai !== item.tanggal_mulai && ` s.d. ${formatTanggal(item.tanggal_selesai)}`}
              {jamKegiatan(item) && `, pukul ${jamKegiatan(item)}`}
            </dd>
            <dt>Tempat</dt>
            <dd>
              {tautanSah(item.lokasi)
                ? <a href={item.lokasi} className="table-link" target="_blank" rel="noopener noreferrer">{item.lokasi}</a>
                : item.lokasi || '-'}
            </dd>
            <dt>Peserta</dt>
            <dd>{item.peserta.map((p) => p.nama).join(', ') || '-'}</dd>
            <dt>Surat undangan</dt>
            <dd>
              {item.surat
                ? <Link to={`/persuratan/${item.surat.id}`} className="table-link">{item.surat.nomor_surat} - {item.surat.perihal}</Link>
                : '-'}
            </dd>
            <dt>Catatan</dt>
            <dd className="agenda-teks">{item.deskripsi || '-'}</dd>
            <dt>Dibuat oleh</dt>
            <dd>{item.created_by_nama}</dd>
          </dl>
        </div>
      </section>

      <Notulen key={id} item={item} onSaved={terapkan} />

      <section className="panel" aria-labelledby="dokumentasi-title">
        <div className="panel-header">
          <h2 id="dokumentasi-title" className="panel-title">Dokumen kegiatan</h2>
          <div className="agenda-aksi">
            <select className="filter-select" aria-label="Jenis file yang diunggah" value={kategori} onChange={(e) => setKategori(e.target.value)}>
              {KATEGORI_DOKUMEN.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
            <FileButton onChange={pilihFile}>
              <Upload size={14} aria-hidden="true" />
              Unggah
            </FileButton>
          </div>
        </div>
        <div className="panel-body">
          {mengunggah > 0 && <p className="form-hint" role="status">{mengunggah} file sedang diunggah…</p>}
          {!item.files.length && !mengunggah && <p className="form-hint">Belum ada file. Maksimal {data.max_upload_mb} MB per file.</p>}
          {KATEGORI_DOKUMEN.map((k) => <React.Fragment key={k}>{daftarFile(k, item.files.filter((f) => kategoriFile(f) === k))}</React.Fragment>)}
        </div>
      </section>

      {formBuka && (
        <AgendaFormModal
          awal={item}
          onClose={() => setFormBuka(false)}
          onSaved={() => { setFormBuka(false); setKabar({ type: 'success', message: 'Kegiatan disimpan.' }); muat(); }}
        />
      )}
      <FilePreviewModal file={lihat} onClose={() => setLihat(null)} />

      <ConfirmDialog
        open={tanya === 'hapus'}
        title="Hapus kegiatan?"
        message={`"${item.judul}" beserta notulen dan filenya akan dihapus.`}
        loading={sibuk}
        onConfirm={hapusKegiatan}
        onCancel={() => setTanya(null)}
      />
      <ConfirmDialog
        open={Boolean(tanya?.id)}
        title="Hapus file?"
        message={`"${tanya?.nama}" akan dipindah ke Arsip.`}
        loading={sibuk}
        onConfirm={hapusFile}
        onCancel={() => setTanya(null)}
      />
      <ConfirmDialog
        open={tanya === 'dinas'}
        title="Isi absensi Dinas Luar?"
        message={`Untuk ${sasaranDinas.map((p) => p.nama).join(', ')} pada hari kerja ${formatTanggal(item.tanggal_mulai)}${item.tanggal_selesai !== item.tanggal_mulai ? ` s.d. ${formatTanggal(item.tanggal_selesai)}` : ''}. Status yang sudah terisi pada tanggal itu akan diganti.`}
        confirmLabel="Isi Dinas Luar"
        confirmVariant="primary"
        loading={sibuk}
        onConfirm={isiDinasLuar}
        onCancel={() => setTanya(null)}
      />
    </>
  );
}
