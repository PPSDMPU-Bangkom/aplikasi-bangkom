import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, Pencil, Trash2, Upload } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ConfirmDialog, ErrorBanner, SkeletonTable, StatusNotice } from '../../components/Feedback.jsx';
import FileButton from '../../components/FileButton.jsx';
import { useAntrean, useSaatUnggahSelesai } from '../../components/StatusUnggah.jsx';
import { antrean } from '../../lib/antreanUnggah.js';
import { formatTanggal, formatUkuranFile, validateClientFile } from '../../lib/format.js';
import FilePreviewModal from '../surat/FilePreviewModal.jsx';
import KegiatanFormModal from './KegiatanFormModal.jsx';
import { KATEGORI_DOKUMEN } from './kegiatanUtil.js';
import '../agenda/agenda.css';

export default function KegiatanDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(() => dataTerakhir('kegiatan.detail', { id }));
  const [galat, setGalat] = useState('');
  const [kabar, setKabar] = useState(null);
  const [formBuka, setFormBuka] = useState(false);
  const [lihat, setLihat] = useState(null);
  const [tanya, setTanya] = useState(null); // 'hapus' atau objek file
  const [sibuk, setSibuk] = useState(false);
  const { antre } = useAntrean();

  const muat = useCallback(async () => {
    setGalat('');
    try {
      setData(await apiRequest('kegiatan.detail', { id }));
    } catch (err) {
      setGalat(err.message || 'Gagal memuat kegiatan.');
    }
  }, [id]);
  useEffect(() => { muat(); }, [muat]);
  useSaatUnggahSelesai(muat);

  const item = data?.item?.id === id ? data.item : null;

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
    await apiRequest('kegiatan.delete', { id });
    navigate('/kegiatan', { replace: true });
  }, 'Gagal menghapus kegiatan.');

  const hapusFile = () => jalankan(async () => {
    setData(await apiRequest('kegiatan.deleteFile', { id, file_id: tanya.id }).then((h) => ({ ...data, item: h.item })));
  }, 'Gagal menghapus file.');

  const pilihFile = (kategori) => (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const salah = files.map((f) => validateClientFile(f, data.max_upload_mb)).find(Boolean);
    if (salah) {
      setGalat(salah);
      return;
    }
    if (files.length) {
      antrean.tambah({
        action: 'kegiatan.uploadFile', data: { kegiatan_id: id, kategori }, files,
        kunci: `kegiatan:${id}:${kategori}`, tempat: { ke: `/kegiatan/${id}`, teks: item.nama }
      });
    }
  };

  const kembali = (
    <Link to="/kegiatan" className="back-link">
      <ArrowLeft size={14} aria-hidden="true" />
      Kembali ke Kegiatan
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
  const tanggal = `${formatTanggal(item.tanggal_mulai)}${item.tanggal_selesai !== item.tanggal_mulai ? ` s.d. ${formatTanggal(item.tanggal_selesai)}` : ''}`;
  // File lama tanpa jenis dianggap Lainnya.
  const jenisFile = (f) => (KATEGORI_DOKUMEN.includes(f.kategori) ? f.kategori : 'Lainnya');

  return (
    <>
      {kembali}
      <div className="page-header">
        <div>
          <h1 className="page-title">{item.nama}</h1>
          <p className="page-subtitle">{item.jenis}</p>
        </div>
        <div className="agenda-aksi">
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
            <dd>{tanggal}</dd>
            <dt>Tempat</dt>
            <dd>{item.tempat || '-'}</dd>
            <dt>Peserta</dt>
            <dd>{item.jumlah_peserta ?? '-'}{item.asal_peserta && ` orang, dari ${item.asal_peserta}`}</dd>
            <dt>Panitia</dt>
            <dd>{item.panitia.map((p) => p.nama).join(', ') || '-'}</dd>
            <dt>Surat terkait</dt>
            <dd>
              {item.surat.length ? item.surat.map((s) => (
                <div key={s.id}><Link to={`/persuratan/${s.id}`} className="table-link">{s.nomor_surat} - {s.perihal}</Link></div>
              )) : '-'}
            </dd>
            <dt>Catatan</dt>
            <dd className="agenda-teks">{item.deskripsi || '-'}</dd>
            <dt>Dibuat oleh</dt>
            <dd>{item.created_by_nama}</dd>
          </dl>
        </div>
      </section>

      <section className="panel" aria-labelledby="dokumen-title">
        <div className="panel-header">
          <h2 id="dokumen-title" className="panel-title">Dokumen kegiatan</h2>
          <span className="form-hint">Maksimal {data.max_upload_mb} MB per file</span>
        </div>
        <div className="panel-body">
          {KATEGORI_DOKUMEN.map((k) => {
            const files = item.files.filter((f) => jenisFile(f) === k);
            const mengunggah = antre.filter((t) => t.kunci === `kegiatan:${id}:${k}`).length;
            return (
              <div key={k} className="kegiatan-jenis">
                <div className="kegiatan-jenis-kepala">
                  <h3 className="agenda-subjudul">{k} <span className="form-hint">({files.length})</span></h3>
                  <FileButton onChange={pilihFile(k)}>
                    <Upload size={14} aria-hidden="true" />
                    Unggah
                  </FileButton>
                </div>
                {mengunggah > 0 && <p className="form-hint" role="status">{mengunggah} file sedang diunggah…</p>}
                {files.length > 0 && (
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
                )}
              </div>
            );
          })}
        </div>
      </section>

      {formBuka && (
        <KegiatanFormModal
          awal={item}
          onClose={() => setFormBuka(false)}
          onSaved={() => { setFormBuka(false); setKabar({ type: 'success', message: 'Kegiatan disimpan.' }); muat(); }}
        />
      )}
      <FilePreviewModal file={lihat} onClose={() => setLihat(null)} />

      <ConfirmDialog
        open={tanya === 'hapus'}
        title="Hapus kegiatan?"
        message={`"${item.nama}" beserta file-filenya akan dihapus.`}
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
    </>
  );
}
