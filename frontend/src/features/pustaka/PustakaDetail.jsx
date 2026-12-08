import React, { useState } from 'react';
import { ArrowLeft, Download, Eye, Pencil, Trash2, Upload } from 'lucide-react';
import { apiRequest } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ConfirmDialog, ErrorBanner } from '../../components/Feedback.jsx';
import FileButton from '../../components/FileButton.jsx';
import { useAntrean } from '../../components/StatusUnggah.jsx';
import { antrean } from '../../lib/antreanUnggah.js';
import { formatTanggalJam, formatUkuranFile, getDriveDownloadUrl, validateClientFile } from '../../lib/format.js';
import FilePreviewModal from '../surat/FilePreviewModal.jsx';
import KontakAksi from './KontakAksi.jsx';
import { MODUL, STATUS_REGULASI } from './modul.js';

export default function PustakaDetail({ item, maxMb, onBack, onEdit, onChanged, onDeleted }) {
  const cfg = MODUL[item.modul];
  const { user } = useAuth();
  const { antre } = useAntrean();
  const [galat, setGalat] = useState('');
  const [lihat, setLihat] = useState(null);
  const [tanya, setTanya] = useState(null); // 'hapus' | objek file
  const [sibuk, setSibuk] = useState(false);

  const bolehHapus = user.role === 'admin' || item.created_by === user.id;
  const mengunggah = antre.filter((t) => t.kunci === `pustaka:${item.id}`).length;
  // Terbaru di atas; nomor versi mengikuti urutan unggah.
  const files = item.files.map((f, i) => ({ ...f, versi: i + 1 })).reverse();

  function pilihFile(e) {
    const dipilih = Array.from(e.target.files || []);
    e.target.value = '';
    const salah = dipilih.map((f) => validateClientFile(f, maxMb)).find(Boolean);
    setGalat(salah || '');
    if (!salah && dipilih.length) {
      antrean.tambah({
        action: 'pustaka.uploadFile', data: { pustaka_id: item.id }, files: dipilih,
        kunci: `pustaka:${item.id}`, tempat: { ke: `/${item.modul}?buka=${item.id}`, teks: item.judul }
      });
    }
  }

  async function hapus() {
    setSibuk(true);
    setGalat('');
    try {
      if (tanya === 'hapus') {
        await apiRequest('pustaka.delete', { id: item.id });
        onDeleted();
        return;
      }
      await apiRequest('pustaka.deleteFile', { id: item.id, file_id: tanya.id });
      await onChanged();
    } catch (err) {
      setGalat(err.message || 'Gagal menghapus.');
    }
    setSibuk(false);
    setTanya(null);
  }

  return (
    <>
      <button type="button" className="back-link pustaka-kembali" onClick={onBack}>
        <ArrowLeft size={14} aria-hidden="true" />
        Kembali ke {cfg.judul}
      </button>

      <div className="page-header">
        <div className="pustaka-kepala">
          <h1 className="page-title">{item.judul}</h1>
          <p className="page-subtitle">
            {item.kategori}
            {item.diubah_pada && ` · diubah ${formatTanggalJam(item.diubah_pada)} oleh ${item.diubah_oleh}`}
          </p>
        </div>
        <div className="file-actions">
          <button type="button" className="btn btn-secondary" onClick={onEdit}>
            <Pencil size={15} aria-hidden="true" />
            Ubah
          </button>
          {bolehHapus && (
            <button type="button" className="btn btn-secondary" onClick={() => setTanya('hapus')}>
              <Trash2 size={15} aria-hidden="true" />
              Hapus
            </button>
          )}
        </div>
      </div>

      <ErrorBanner message={galat} />

      <section className="panel">
        <div className="panel-body">
          <dl className="meta-list">
            {cfg.isian.filter(([k]) => item.data[k]).map(([k, label, props]) => (
              <React.Fragment key={k}>
                <dt>{label}</dt>
                <dd className={props.type === 'textarea' ? 'pustaka-paragraf' : undefined}>
                  {k === 'status'
                    ? <span className={STATUS_REGULASI[item.data[k]]}>{item.data[k]}</span>
                    : item.data[k]}
                </dd>
              </React.Fragment>
            ))}
          </dl>
          {!cfg.isian.some(([k]) => item.data[k]) && <p className="form-hint">Belum ada keterangan.</p>}
          {item.modul === 'kontak' && <KontakAksi kontak={item} denganTeks />}
        </div>
      </section>

      {cfg.adaFile && (
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">File</h2>
            <FileButton onChange={pilihFile}>
              <Upload size={15} aria-hidden="true" />
              {cfg.tombolUnggah}
            </FileButton>
          </div>
          {mengunggah > 0 && <div className="panel-body"><p className="form-hint" role="status">{mengunggah} file sedang diunggah…</p></div>}
          {!files.length ? (
            !mengunggah && <div className="panel-body"><p className="form-hint">Belum ada file. Maksimal {maxMb} MB per file.</p></div>
          ) : (
            <ul className="file-list">
              {files.map((f, i) => (
                <li key={f.id} className="file-row">
                  <div className="file-info">
                    <div>
                      <div className="file-name" title={f.nama}>{f.nama}</div>
                      <div className="file-meta">
                        {item.modul === 'dokumen' && `Versi ${f.versi}${i === 0 ? ' (terbaru)' : ''} · `}
                        {formatUkuranFile(f.ukuran)} · {formatTanggalJam(f.tanggal)}
                      </div>
                    </div>
                  </div>
                  <div className="file-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLihat(f)} aria-label={`Lihat ${f.nama}`}>
                      <Eye size={14} aria-hidden="true" />
                    </button>
                    <a className="btn btn-ghost btn-sm" href={getDriveDownloadUrl(f.drive_file_id)} target="_blank"
                      rel="noopener noreferrer" aria-label={`Unduh ${f.nama}`}>
                      <Download size={14} aria-hidden="true" />
                    </a>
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
        </section>
      )}

      <FilePreviewModal file={lihat} onClose={() => setLihat(null)} />
      <ConfirmDialog
        open={Boolean(tanya)}
        title={tanya === 'hapus' ? `Hapus ${cfg.benda} ini?` : 'Hapus file ini?'}
        message={tanya === 'hapus'
          ? (files.length
            ? `"${item.judul}" dihapus dan ${files.length} file-nya dipindah ke folder Arsip di Drive. Admin masih bisa memulihkannya.`
            : `"${item.judul}" dihapus dari daftar. Admin masih bisa memulihkannya.`)
          : `"${tanya?.nama}" dipindah ke folder Arsip di Drive.`}
        confirmLabel="Hapus"
        confirmVariant="danger"
        loading={sibuk}
        onConfirm={hapus}
        onCancel={() => setTanya(null)}
      />
    </>
  );
}
