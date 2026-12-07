import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { apiRequest } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Modal,
  SkeletonTable,
  StatusNotice
} from '../../components/Feedback.jsx';
import FileButton from '../../components/FileButton.jsx';
import {
  formatTanggal,
  formatTanggalJam,
  formatUkuranFile,
  getDriveDownloadUrl,
  getDriveViewUrl,
  readFileAsBase64,
  validateClientFile
} from '../../lib/format.js';
import {
  INSTRUKSI_CEPAT,
  JENIS_LABEL_MAP,
  getAsalTujuanLabel,
  getDisposisiStatusInfo,
  getSuratStatusInfo
} from './suratConstants.js';
import FilePreviewModal from './FilePreviewModal.jsx';
import SuratFormModal from './SuratFormModal.jsx';

function DisposisiFormModal({
  open,
  initialData,
  defaultDeadline,
  anggota = [],
  loading,
  serverError,
  onSubmit,
  onClose
}) {
  const isEdit = Boolean(initialData);
  const [penerimaIds, setPenerimaIds] = useState([]);
  const [instruksiPilihan, setInstruksiPilihan] = useState(INSTRUKSI_CEPAT[0]);
  const [instruksiCustom, setInstruksiCustom] = useState('');
  const [catatan, setCatatan] = useState('');
  const [deadline, setDeadline] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) {
      return;
    }
    if (initialData) {
      setPenerimaIds([initialData.penerima_id]);
      if (INSTRUKSI_CEPAT.includes(initialData.instruksi)) {
        setInstruksiPilihan(initialData.instruksi);
        setInstruksiCustom('');
      } else {
        setInstruksiPilihan('__lainnya__');
        setInstruksiCustom(initialData.instruksi || '');
      }
      setCatatan(initialData.catatan || '');
      setDeadline(initialData.deadline || '');
    } else {
      setPenerimaIds([]);
      setInstruksiPilihan(INSTRUKSI_CEPAT[0]);
      setInstruksiCustom('');
      setCatatan('');
      // Deadline disposisi baru otomatis terisi dari deadline dokumen, tetap bisa diubah.
      setDeadline(defaultDeadline || '');
    }
    setFormError('');
  }, [open, initialData, defaultDeadline]);

  if (!open) {
    return null;
  }

  function togglePenerima(userId) {
    setPenerimaIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  function handleSubmit(e) {
    e.preventDefault();
    const instruksiFinal =
      instruksiPilihan === '__lainnya__' ? instruksiCustom.trim() : instruksiPilihan;

    if (!isEdit && penerimaIds.length === 0) {
      setFormError('Pilih minimal satu penerima disposisi.');
      return;
    }
    if (!instruksiFinal) {
      setFormError('Instruksi disposisi wajib diisi.');
      return;
    }

    setFormError('');
    onSubmit({
      id: initialData?.id,
      penerima_ids: penerimaIds,
      instruksi: instruksiFinal,
      catatan: catatan.trim(),
      deadline: deadline || ''
    });
  }

  return (
    <Modal labelledBy="disp-modal-title" busy={loading} onClose={onClose}>
      <div className="modal-header">
        <h2 id="disp-modal-title" className="modal-title">
          {isEdit ? `Ubah Disposisi (${initialData.penerima_nama})` : 'Tambah Disposisi'}
        </h2>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onClose}
          disabled={loading}
          aria-label="Tutup form"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="modal-body">
          <ErrorBanner message={formError || serverError} />

          {!isEdit && (
            <div className="form-field">
              <span className="form-label">Penerima Disposisi</span>
              <div className="checkbox-list" role="group" aria-label="Pilih penerima disposisi">
                {anggota.map((u) => (
                  <label key={u.id} className="checkbox-item">
                    <input
                      type="checkbox"
                      checked={penerimaIds.includes(u.id)}
                      onChange={() => togglePenerima(u.id)}
                      disabled={loading}
                    />
                    <span>{u.nama}</span>
                  </label>
                ))}
              </div>
              <span className="form-hint">Boleh memilih satu atau beberapa anggota sekaligus.</span>
            </div>
          )}

          <div className="form-field">
            <label htmlFor="disp-instruksi" className="form-label">
              Instruksi
            </label>
            <select
              id="disp-instruksi"
              className="form-select"
              value={instruksiPilihan}
              onChange={(e) => setInstruksiPilihan(e.target.value)}
              disabled={loading}
            >
              {INSTRUKSI_CEPAT.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
              <option value="__lainnya__">Lainnya (tulis sendiri)</option>
            </select>
          </div>

          {instruksiPilihan === '__lainnya__' && (
            <div className="form-field">
              <label htmlFor="disp-instruksi-custom" className="form-label">
                Instruksi Khusus
              </label>
              <input
                id="disp-instruksi-custom"
                type="text"
                className="form-input"
                value={instruksiCustom}
                onChange={(e) => setInstruksiCustom(e.target.value)}
                placeholder="Tulis instruksi"
                required
                disabled={loading}
              />
            </div>
          )}

          <div className="form-field">
            <label htmlFor="disp-deadline" className="form-label">
              Deadline (opsional)
            </label>
            <input
              id="disp-deadline"
              type="date"
              className="form-input"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              disabled={loading}
            />
          </div>

          <div className="form-field">
            <label htmlFor="disp-catatan" className="form-label">
              Catatan (opsional)
            </label>
            <textarea
              id="disp-catatan"
              className="form-textarea"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Arahan tambahan bila perlu"
              disabled={loading}
            />
          </div>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={loading}
          >
            Batal
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Kirim Disposisi'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function TindakLanjutFormModal({
  open,
  defaultDisposisiId,
  disposisiList = [],
  suratKeluarOptions = [],
  maxUploadMb = 20,
  loading,
  uploadStatusText = '',
  serverError,
  onSubmit,
  onClose
}) {
  const [disposisiId, setDisposisiId] = useState('');
  const [isi, setIsi] = useState('');
  const [suratBalasanId, setSuratBalasanId] = useState('');
  const [files, setFiles] = useState([]);
  const [formError, setFormError] = useState('');
  const isiRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setDisposisiId(defaultDisposisiId || '');
    setIsi('');
    setSuratBalasanId('');
    setFiles([]);
    setFormError('');
    window.setTimeout(() => isiRef.current?.focus(), 0);
  }, [open, defaultDisposisiId]);

  if (!open) {
    return null;
  }

  function handleFilePick(e) {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (!picked.length) {
      return;
    }
    for (const file of picked) {
      const errMsg = validateClientFile(file, maxUploadMb);
      if (errMsg) {
        setFormError(errMsg);
        return;
      }
    }
    setFormError('');
    setFiles((prev) => [...prev, ...picked]);
  }

  function removeFile(index) {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!isi.trim() && files.length === 0 && !suratBalasanId) {
      setFormError('Isi laporan, lampiran file, atau surat keluar balasan minimal salah satu wajib diisi.');
      return;
    }
    setFormError('');
    onSubmit({
      disposisi_id: disposisiId,
      isi: isi.trim(),
      surat_balasan_id: suratBalasanId,
      files
    });
  }

  return (
    <Modal labelledBy="tl-modal-title" busy={loading} onClose={onClose}>
      <div className="modal-wide">
        <div className="modal-header">
          <h2 id="tl-modal-title" className="modal-title">
            Tambah Laporan Tindak Lanjut
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            disabled={loading}
            aria-label="Tutup form"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body modal-scroll-body">
            <ErrorBanner message={formError || serverError} />

            {disposisiList.length > 0 && (
              <div className="form-field">
                <label htmlFor="tl-disp" className="form-label">
                  Terkait Disposisi (opsional)
                </label>
                <select
                  id="tl-disp"
                  className="form-select"
                  value={disposisiId}
                  onChange={(e) => setDisposisiId(e.target.value)}
                  disabled={loading}
                >
                  <option value="">Umum (semua disposisi pada dokumen ini)</option>
                  {disposisiList.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.penerima_nama} — {d.instruksi}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-field">
              <label htmlFor="tl-isi" className="form-label">
                Uraian Tindak Lanjut
              </label>
              <textarea
                ref={isiRef}
                id="tl-isi"
                className="form-textarea"
                value={isi}
                onChange={(e) => setIsi(e.target.value)}
                placeholder="Jelaskan hasil tindak lanjut yang telah dikerjakan"
                disabled={loading}
              />
            </div>

            <div className="form-field">
              <label htmlFor="tl-balasan" className="form-label">
                Tautkan Surat Keluar Balasan (opsional)
              </label>
              <select
                id="tl-balasan"
                className="form-select"
                value={suratBalasanId}
                onChange={(e) => setSuratBalasanId(e.target.value)}
                disabled={loading}
              >
                <option value="">Tidak ditautkan</option>
                {suratKeluarOptions.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {sk.nomor_surat} — {sk.perihal}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <span className="form-label">Lampiran Bukti / Dokumen (opsional)</span>
              <div>
                <FileButton onChange={handleFilePick} disabled={loading}>
                  <Upload size={14} aria-hidden="true" />
                  Pilih File
                </FileButton>
              </div>
              <span className="form-hint">
                Disimpan otomatis ke folder Tindak Lanjut di Drive. Maksimal {maxUploadMb} MB per file.
              </span>

              {files.length > 0 && (
                <ul className="picked-file-list">
                  {files.map((file, idx) => (
                    <li key={`${file.name}-${idx}`} className="picked-file-item">
                      <span>
                        {file.name}{' '}
                        <span className="form-hint">({formatUkuranFile(file.size)})</span>
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm btn-hapus"
                        onClick={() => removeFile(idx)}
                        disabled={loading}
                        aria-label={`Batalkan ${file.name}`}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="modal-footer">
            {uploadStatusText && (
              <span className="form-hint" style={{ marginRight: 'auto' }}>
                {uploadStatusText}
              </span>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={loading}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Menyimpan...' : 'Simpan Laporan'}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

// key={id}: pindah ke dokumen lain memulai halaman dari nol, sehingga aksi yang masih
// berjalan di dokumen sebelumnya tidak menimpa tampilan dokumen baru.
export default function SuratDetailRoute() {
  const { id } = useParams();
  return <SuratDetailPage key={id} />;
}

function SuratDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [detail, setDetail] = useState(null);
  const [anggota, setAnggota] = useState([]);
  const [suratMasukOptions, setSuratMasukOptions] = useState([]);
  const [suratKeluarOptions, setSuratKeluarOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  // Modal & aksi
  const [previewFile, setPreviewFile] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  // ID dokumen atau laporan yang file-nya sedang diunggah.
  const [uploadingId, setUploadingId] = useState('');
  const [togglingTerlaksana, setTogglingTerlaksana] = useState(false);

  const [dispModalOpen, setDispModalOpen] = useState(false);
  const [editingDisp, setEditingDisp] = useState(null);
  const [dispSaving, setDispSaving] = useState(false);
  const [dispError, setDispError] = useState('');
  const [busyDispId, setBusyDispId] = useState('');

  const [tlModalOpen, setTlModalOpen] = useState(false);
  const [tlDefaultDispId, setTlDefaultDispId] = useState('');
  const [tlSaving, setTlSaving] = useState(false);
  const [tlUploadStatus, setTlUploadStatus] = useState('');
  const [tlError, setTlError] = useState('');

  const [komentarText, setKomentarText] = useState('');

  const [confirmState, setConfirmState] = useState({
    open: false,
    type: null,
    target: null
  });
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Nomor muat ulang: jawaban lama tidak boleh menimpa perubahan yang lebih baru.
  const urutan = useRef(0);

  const loadDetail = useCallback(async () => {
    const nomor = ++urutan.current;
    setLoading(true);
    setError('');
    try {
      // Daftar surat hanya untuk pilihan balasan, jadi halaman tidak menunggunya.
      apiRequest('surat.list')
        .then((res) => {
          const list = res.items || [];
          setSuratMasukOptions(list.filter((s) => s.jenis === 'masuk' && s.id !== id));
          setSuratKeluarOptions(list.filter((s) => s.jenis === 'keluar' && s.id !== id));
        })
        .catch((err) => setError(err.message || 'Gagal memuat pilihan surat balasan.'));
      const [detailRes, anggotaRes] = await Promise.all([
        apiRequest('surat.detail', { id }),
        apiRequest('anggota.list')
      ]);
      if (nomor !== urutan.current) return;
      setDetail(detailRes);
      setAnggota((anggotaRes.items || []).filter((u) => u.aktif));
    } catch (err) {
      setError(err.message || 'Gagal memuat detail dokumen.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  // Kerangka hanya untuk muatan pertama; muat ulang setelah aksi berjalan di belakang
  // supaya isi halaman dan posisi gulir tidak hilang.
  if (!detail) {
    return (
      <>
        <Link to="/persuratan" className="back-link">
          <ArrowLeft size={15} aria-hidden="true" />
          Kembali ke Persuratan
        </Link>
        {error && !loading ? (
          <ErrorBanner message={error} onRetry={loadDetail} />
        ) : (
          <section className="panel">
            <SkeletonTable rows={6} cols={2} />
          </section>
        )}
      </>
    );
  }

  const { surat, files, disposisi, tindak_lanjut: tindakLanjut, komentar, riwayat } = detail;
  const maxUploadMb = detail.max_upload_mb || 20;
  const statusInfo = getSuratStatusInfo(surat.status);
  const isMasukKeluar = surat.jenis === 'masuk' || surat.jenis === 'keluar';
  const canDeleteDoc = user?.role === 'admin' || surat.created_by === user?.id;

  const dispById = {};
  for (const d of disposisi) {
    dispById[d.id] = d;
  }

  // Ubah tampilan lebih dulu tanpa menunggu server.
  function ubahDetail(ubah) {
    urutan.current += 1;
    setDetail((lama) => ubah(lama));
  }

  // Server menolak: kembalikan data asli, baru tampilkan alasannya.
  async function batalkanPerubahan(pesan) {
    await loadDetail();
    setError(pesan);
  }

  async function handleEditSubmit(formData) {
    setEditSaving(true);
    setEditError('');
    try {
      const { files: _unused, ...payload } = formData;
      const res = await apiRequest('surat.update', payload);
      setEditOpen(false);
      setNotice({
        type: res.warning ? 'warning' : 'success',
        message: res.warning || 'Perubahan data dokumen berhasil disimpan.'
      });
      loadDetail();
    } catch (err) {
      setEditError(err.message || 'Gagal memperbarui dokumen.');
    } finally {
      setEditSaving(false);
    }
  }

  async function handleToggleTerlaksana() {
    setTogglingTerlaksana(true);
    setError('');
    try {
      const next = !surat.terlaksana;
      ubahDetail((lama) => ({
        ...lama,
        surat: { ...lama.surat, terlaksana: next, status: next ? 'terlaksana' : 'belum' }
      }));
      await apiRequest('surat.toggleTerlaksana', { id: surat.id, terlaksana: next });
      setNotice({
        type: 'success',
        message: next
          ? 'Dokumen ditandai Terlaksana.'
          : 'Tanda Terlaksana dibatalkan.'
      });
      loadDetail();
    } catch (err) {
      await batalkanPerubahan(err.message || 'Gagal mengubah status terlaksana.');
    } finally {
      setTogglingTerlaksana(false);
    }
  }

  // Dipakai untuk lampiran dokumen ({ surat_id }) maupun file laporan ({ tindak_lanjut_id }).
  async function handleFileUpload(e, action, target) {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (!picked.length) {
      return;
    }

    for (const file of picked) {
      const errMsg = validateClientFile(file, maxUploadMb);
      if (errMsg) {
        setError(errMsg);
        return;
      }
    }

    setUploadingId(target.surat_id || target.tindak_lanjut_id);
    setError('');
    const failed = [];
    for (const file of picked) {
      try {
        const base64 = await readFileAsBase64(file);
        await apiRequest(action, {
          ...target,
          nama: file.name,
          content_base64: base64
        });
      } catch (err) {
        failed.push(`${file.name} (${err.message})`);
      }
    }
    setUploadingId('');

    if (failed.length) {
      setNotice({
        type: 'warning',
        message: `Sebagian file gagal diunggah: ${failed.join('; ')}`
      });
    } else {
      setNotice({
        type: 'success',
        message: `${picked.length} file berhasil diunggah.`
      });
    }
    loadDetail();
  }

  async function handleDisposisiSubmit(formData) {
    setDispSaving(true);
    setDispError('');
    try {
      if (formData.id) {
        await apiRequest('disposisi.update', {
          id: formData.id,
          instruksi: formData.instruksi,
          catatan: formData.catatan,
          deadline: formData.deadline
        });
        setNotice({ type: 'success', message: 'Disposisi berhasil diperbarui.' });
      } else {
        await apiRequest('disposisi.create', {
          surat_id: surat.id,
          penerima_ids: formData.penerima_ids,
          instruksi: formData.instruksi,
          catatan: formData.catatan,
          deadline: formData.deadline
        });
        setNotice({ type: 'success', message: 'Disposisi berhasil ditambahkan.' });
      }
      setDispModalOpen(false);
      loadDetail();
    } catch (err) {
      setDispError(err.message || 'Gagal menyimpan disposisi.');
    } finally {
      setDispSaving(false);
    }
  }

  async function handleDisposisiStatusChange(dispId, nextStatus) {
    setBusyDispId(dispId);
    setError('');
    ubahDetail((lama) => ({
      ...lama,
      disposisi: lama.disposisi.map((x) =>
        x.id === dispId ? { ...x, status: nextStatus, status_by_nama: '' } : x
      )
    }));
    try {
      await apiRequest('disposisi.updateStatus', { id: dispId, status: nextStatus });
      const label = getDisposisiStatusInfo(nextStatus).label;
      setNotice({ type: 'success', message: `Status disposisi diubah menjadi ${label}.` });
      loadDetail();
    } catch (err) {
      await batalkanPerubahan(err.message || 'Gagal memperbarui status disposisi.');
    } finally {
      setBusyDispId('');
    }
  }

  async function handleTindakLanjutSubmit(formData) {
    setTlSaving(true);
    setTlError('');
    setTlUploadStatus('');
    try {
      const created = await apiRequest('tindaklanjut.create', {
        surat_id: surat.id,
        disposisi_id: formData.disposisi_id,
        isi: formData.isi,
        surat_balasan_id: formData.surat_balasan_id,
        has_files: formData.files.length > 0
      });

      const failed = [];
      for (let i = 0; i < formData.files.length; i += 1) {
        const file = formData.files[i];
        setTlUploadStatus(`Mengunggah file ${i + 1} dari ${formData.files.length}...`);
        try {
          const base64 = await readFileAsBase64(file);
          await apiRequest('tindaklanjut.uploadFile', {
            tindak_lanjut_id: created.item.id,
            nama: file.name,
            content_base64: base64
          });
        } catch (err) {
          failed.push(`${file.name} (${err.message})`);
        }
      }

      setTlModalOpen(false);
      setTlUploadStatus('');

      if (failed.length) {
        setNotice({
          type: 'warning',
          message: `Laporan tersimpan, tetapi sebagian file gagal diunggah: ${failed.join('; ')}`
        });
      } else {
        setNotice({ type: 'success', message: 'Laporan tindak lanjut berhasil disimpan.' });
      }
      loadDetail();
    } catch (err) {
      setTlError(err.message || 'Gagal menyimpan laporan tindak lanjut.');
    } finally {
      setTlSaving(false);
      setTlUploadStatus('');
    }
  }

  async function handleKomentarSubmit(e) {
    e.preventDefault();
    const isi = komentarText.trim();
    if (!isi) {
      return;
    }
    setError('');
    setKomentarText('');
    const sementara = {
      id: `sementara-${Date.now()}`,
      sementara: true,
      isi,
      created_at: new Date().toISOString(),
      created_by: user?.id,
      created_by_nama: user?.nama
    };
    ubahDetail((lama) => ({ ...lama, komentar: [...lama.komentar, sementara] }));
    try {
      await apiRequest('komentar.create', { surat_id: surat.id, isi });
      loadDetail();
    } catch (err) {
      setKomentarText((ketikan) => ketikan || isi);
      await batalkanPerubahan(err.message || 'Gagal mengirim komentar.');
    }
  }

  async function handleConfirmDelete() {
    const { type, target } = confirmState;
    if (!type) {
      return;
    }
    setError('');
    const daftar = {
      file: 'files',
      disposisi: 'disposisi',
      tindaklanjut: 'tindak_lanjut',
      komentar: 'komentar'
    }[type];
    if (daftar && target) {
      setConfirmState({ open: false, type: null, target: null });
      ubahDetail((lama) => ({ ...lama, [daftar]: lama[daftar].filter((x) => x.id !== target.id) }));
    } else {
      setConfirmLoading(true);
    }
    try {
      if (type === 'surat') {
        const res = await apiRequest('surat.delete', { id: surat.id });
        // Peringatan dititipkan ke halaman daftar karena halaman ini langsung ditutup.
        navigate(`/persuratan?jenis=${surat.jenis}`, {
          replace: true,
          state: res.warning
            ? { notice: { type: 'warning', message: `Dokumen sudah dihapus. ${res.warning}` } }
            : null
        });
        return;
      }
      if (type === 'file' && target) {
        const res = await apiRequest('surat.deleteFile', { id: target.id });
        setNotice({
          type: res.warning ? 'warning' : 'success',
          message: res.warning || `File "${target.nama}" dipindahkan ke Arsip.`
        });
      }
      if (type === 'disposisi' && target) {
        await apiRequest('disposisi.delete', { id: target.id });
        setNotice({
          type: 'success',
          message: `Disposisi untuk ${target.penerima_nama} berhasil dihapus.`
        });
      }
      if (type === 'tindaklanjut' && target) {
        const res = await apiRequest('tindaklanjut.delete', { id: target.id });
        setNotice({
          type: res.warning ? 'warning' : 'success',
          message: res.warning || 'Laporan tindak lanjut berhasil dihapus.'
        });
      }
      if (type === 'komentar' && target) {
        await apiRequest('komentar.delete', { id: target.id });
        setNotice({
          type: 'success',
          message: 'Komentar berhasil dihapus.'
        });
      }
      loadDetail();
    } catch (err) {
      setConfirmState({ open: false, type: null, target: null });
      await batalkanPerubahan(err.message || 'Gagal menghapus data.');
    } finally {
      setConfirmLoading(false);
    }
  }

  function getConfirmTitle() {
    if (confirmState.type === 'surat') return 'Hapus Dokumen?';
    if (confirmState.type === 'file') return 'Hapus File Lampiran?';
    if (confirmState.type === 'disposisi') return 'Hapus Disposisi?';
    if (confirmState.type === 'tindaklanjut') return 'Hapus Laporan Tindak Lanjut?';
    if (confirmState.type === 'komentar') return 'Hapus Komentar?';
    return 'Konfirmasi Hapus';
  }

  function getConfirmMessage() {
    if (confirmState.type === 'surat') {
      return `Dokumen "${surat.nomor_surat} — ${surat.perihal}" akan dihapus dari daftar aktif dan seluruh file lampirannya dipindahkan ke folder Arsip.`;
    }
    if (confirmState.type === 'file') {
      return `File "${confirmState.target?.nama}" akan dihapus dari dokumen ini dan dipindahkan ke folder Arsip.`;
    }
    if (confirmState.type === 'disposisi') {
      return `Disposisi untuk ${confirmState.target?.penerima_nama} akan dihapus.`;
    }
    if (confirmState.type === 'tindaklanjut') {
      const fileCount = confirmState.target?.files?.length || 0;
      return fileCount > 0
        ? `Laporan tindak lanjut dari ${confirmState.target?.created_by_nama} akan dihapus dan ${fileCount} file lampirannya dipindahkan ke folder Arsip.`
        : `Laporan tindak lanjut dari ${confirmState.target?.created_by_nama} akan dihapus.`;
    }
    if (confirmState.type === 'komentar') {
      return `Komentar dari ${confirmState.target?.created_by_nama} akan dihapus.`;
    }
    return '';
  }

  return (
    <>
      <div>
        <Link to={`/persuratan?jenis=${surat.jenis}`} className="back-link">
          <ArrowLeft size={15} aria-hidden="true" />
          Kembali ke {JENIS_LABEL_MAP[surat.jenis] || 'Persuratan'}
        </Link>

        <div className="page-header">
          <div style={{ minWidth: 0 }}>
            <h1 className="page-title">{surat.perihal}</h1>
            <div className="cell-meta-row">
              <span className="page-subtitle" style={{ margin: 0 }}>
                {JENIS_LABEL_MAP[surat.jenis]} &middot; {surat.nomor_surat}
              </span>
              <span className={statusInfo.badgeClass}>{statusInfo.label}</span>
              {surat.terlambat && <span className="badge badge-terlambat">Terlambat</span>}
            </div>
          </div>

          <div className="page-actions">
            {surat.disposisi_count === 0 && (
              <button
                type="button"
                className={surat.terlaksana ? 'btn btn-secondary' : 'btn btn-primary'}
                onClick={handleToggleTerlaksana}
                disabled={togglingTerlaksana}
              >
                {surat.terlaksana ? (
                  <>
                    <RotateCcw size={15} aria-hidden="true" />
                    {togglingTerlaksana ? 'Memproses...' : 'Batalkan Terlaksana'}
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    {togglingTerlaksana ? 'Memproses...' : 'Tandai Terlaksana'}
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setEditError('');
                setEditOpen(true);
              }}
            >
              <Pencil size={15} aria-hidden="true" />
              Ubah
            </button>

            {canDeleteDoc && (
              <button
                type="button"
                className="btn btn-ghost btn-hapus"
                onClick={() => setConfirmState({ open: true, type: 'surat', target: surat })}
              >
                <Trash2 size={15} aria-hidden="true" />
                Hapus
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="notice-stack">
        <ErrorBanner message={error} onRetry={loadDetail} />
        {notice && (
          <StatusNotice
            type={notice.type}
            message={notice.message}
            onClose={() => setNotice(null)}
          />
        )}
      </div>

      <div className="detail-grid">
        {/* Kolom kiri: Informasi dokumen, File, Disposisi, Laporan Tindak Lanjut */}
        <div className="detail-col">
          <section className="panel" aria-labelledby="info-dokumen-heading">
            <div className="panel-header">
              <h2 id="info-dokumen-heading" className="panel-title">
                Informasi Dokumen
              </h2>
            </div>
            <div className="panel-body">
              <dl className="meta-list">
                <dt>Jenis Dokumen</dt>
                <dd>{JENIS_LABEL_MAP[surat.jenis]}</dd>

                <dt>Nomor Surat</dt>
                <dd>{surat.nomor_surat}</dd>

                {surat.no_agenda && (
                  <>
                    <dt>Nomor Agenda</dt>
                    <dd>{surat.no_agenda}</dd>
                  </>
                )}

                <dt>Tanggal Surat</dt>
                <dd>{formatTanggal(surat.tanggal_surat)}</dd>

                {isMasukKeluar && (
                  <>
                    <dt>{surat.jenis === 'masuk' ? 'Tanggal Diterima' : 'Tanggal Dikirim'}</dt>
                    <dd>{formatTanggal(surat.tanggal_terima_kirim)}</dd>
                  </>
                )}

                <dt>{getAsalTujuanLabel(surat.jenis).replace(' (opsional)', '')}</dt>
                <dd>{surat.asal_tujuan || '-'}</dd>

                <dt>Sifat</dt>
                <dd>{surat.sifat}</dd>

                <dt>Deadline Dokumen</dt>
                <dd>
                  {surat.deadline ? formatTanggal(surat.deadline) : '-'}
                  {!surat.deadline && surat.effective_deadline && (
                    <span className="form-hint">
                      {' '}(deadline disposisi terdekat: {formatTanggal(surat.effective_deadline)})
                    </span>
                  )}
                </dd>

                <dt>Status Pelaksanaan</dt>
                <dd>
                  <span>{statusInfo.label}</span>
                  {surat.disposisi_count === 0 && surat.terlaksana && surat.terlaksana_at && (
                    <span className="cell-sub">
                      Ditandai oleh {surat.terlaksana_by_nama} pada {formatTanggalJam(surat.terlaksana_at)}
                    </span>
                  )}
                  {surat.disposisi_count > 0 && (
                    <span className="cell-sub">
                      Otomatis mengikuti disposisi ({surat.disposisi_selesai_count} dari {surat.disposisi_count} selesai)
                    </span>
                  )}
                </dd>

                {surat.ringkasan && (
                  <>
                    <dt>Ringkasan Isi</dt>
                    <dd style={{ whiteSpace: 'pre-wrap' }}>{surat.ringkasan}</dd>
                  </>
                )}

                {surat.balasan_dari && (
                  <>
                    <dt>Balasan dari Surat Masuk</dt>
                    <dd>
                      <Link to={`/persuratan/${surat.balasan_dari.id}`} className="table-link">
                        {surat.balasan_dari.nomor_surat} — {surat.balasan_dari.perihal}
                      </Link>
                    </dd>
                  </>
                )}

                {surat.surat_balasan && surat.surat_balasan.length > 0 && (
                  <>
                    <dt>Surat Keluar Balasan</dt>
                    <dd>
                      {surat.surat_balasan.map((b) => (
                        <div key={b.id}>
                          <Link to={`/persuratan/${b.id}`} className="table-link">
                            {b.nomor_surat} — {b.perihal}
                          </Link>
                        </div>
                      ))}
                    </dd>
                  </>
                )}

                <dt>Dicatat Oleh</dt>
                <dd>
                  {surat.created_by_nama} &middot; {formatTanggalJam(surat.created_at)}
                </dd>
              </dl>
            </div>
          </section>

          {/* File & Lampiran */}
          <section className="panel" aria-labelledby="file-dokumen-heading">
            <div className="panel-header">
              <h2 id="file-dokumen-heading" className="panel-title">
                File &amp; Lampiran ({files.length})
              </h2>
              <FileButton
                onChange={(e) => handleFileUpload(e, 'surat.uploadFile', { surat_id: surat.id })}
                disabled={Boolean(uploadingId)}
              >
                <Upload size={14} aria-hidden="true" />
                {uploadingId === surat.id ? 'Mengunggah...' : 'Unggah File'}
              </FileButton>
            </div>

            {files.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="Belum ada file terlampir"
                description={`Unggah scan PDF, gambar, atau dokumen Office (maksimal ${maxUploadMb} MB per file).`}
              />
            ) : (
              <ul className="file-list">
                {files.map((file) => {
                  const canDeleteFile =
                    user?.role === 'admin' ||
                    surat.created_by === user?.id ||
                    file.created_by === user?.id;
                  return (
                    <li key={file.id} className="file-row">
                      <div className="file-info">
                        <FileText size={18} aria-hidden="true" />
                        <div style={{ minWidth: 0 }}>
                          <div className="file-name" title={file.nama}>{file.nama}</div>
                          <div className="file-meta">
                            {formatUkuranFile(file.ukuran)} &middot; Diunggah {file.created_by_nama} ({formatTanggalJam(file.created_at)})
                          </div>
                        </div>
                      </div>
                      <div className="file-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setPreviewFile(file)}
                        >
                          <Eye size={14} aria-hidden="true" />
                          Pratinjau
                        </button>
                        <a
                          href={getDriveViewUrl(file.drive_file_id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm"
                          title="Buka di Google Drive"
                        >
                          <ExternalLink size={14} aria-hidden="true" />
                          Buka di Drive
                        </a>
                        <a
                          href={getDriveDownloadUrl(file.drive_file_id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm"
                          aria-label={`Unduh ${file.nama}`}
                          title="Unduh file"
                        >
                          <Download size={14} aria-hidden="true" />
                        </a>
                        {canDeleteFile && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm btn-hapus"
                            onClick={() =>
                              setConfirmState({ open: true, type: 'file', target: file })
                            }
                            aria-label={`Hapus ${file.nama}`}
                            title="Hapus file (pindah ke Arsip)"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Disposisi */}
          <section className="panel" aria-labelledby="disposisi-heading">
            <div className="panel-header">
              <h2 id="disposisi-heading" className="panel-title">
                Disposisi ({disposisi.length})
              </h2>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setDispError('');
                  setEditingDisp(null);
                  setDispModalOpen(true);
                }}
              >
                <Plus size={14} aria-hidden="true" />
                Tambah Disposisi
              </button>
            </div>

            {disposisi.length === 0 ? (
              <div className="panel-body">
                <p className="form-hint" style={{ margin: 0 }}>
                  Belum ada disposisi. Dokumen ini dapat ditandai Terlaksana langsung di kanan atas, atau didisposisikan ke anggota tim.
                </p>
              </div>
            ) : (
              <div className="stack-list">
                {disposisi.map((d) => {
                  const st = getDisposisiStatusInfo(d.status);
                  const isPenerima = d.penerima_id === user?.id;
                  const canManage =
                    d.status !== 'selesai' &&
                    (user?.role === 'admin' || d.created_by === user?.id);
                  const isBusy = busyDispId === d.id;

                  return (
                    <div key={d.id} className="stack-row">
                      <div className="stack-row-head">
                        <div>
                          <strong>{d.penerima_nama}</strong>
                          {isPenerima && <span className="form-hint"> (Anda)</span>}
                          <div className="cell-meta-row">
                            <span className={st.badgeClass}>{st.label}</span>
                            {d.terlambat && (
                              <span className="badge badge-terlambat">Terlambat</span>
                            )}
                            {d.deadline && (
                              <span className="form-hint">
                                Deadline: {formatTanggal(d.deadline)}
                              </span>
                            )}
                          </div>
                        </div>

                        {canManage && (
                          <div className="file-actions">
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                setDispError('');
                                setEditingDisp(d);
                                setDispModalOpen(true);
                              }}
                            >
                              <Pencil size={13} aria-hidden="true" />
                              Ubah
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm btn-hapus"
                              onClick={() =>
                                setConfirmState({ open: true, type: 'disposisi', target: d })
                              }
                            >
                              <Trash2 size={13} aria-hidden="true" />
                              Hapus
                            </button>
                          </div>
                        )}
                      </div>

                      <div>
                        <span><strong>Instruksi:</strong> {d.instruksi}</span>
                        {d.catatan && (
                          <div className="cell-sub" style={{ color: 'var(--text-secondary)' }}>
                            Catatan: {d.catatan}
                          </div>
                        )}
                      </div>

                      <div className="form-hint">
                        Ditunjuk oleh {d.created_by_nama} ({formatTanggalJam(d.created_at)})
                        {d.status === 'selesai' && d.selesai_at && (
                          <> &middot; Selesai pada {formatTanggalJam(d.selesai_at)}</>
                        )}
                        {d.status === 'proses' && d.status_by_nama && d.status_at && (
                          <> &middot; Status diubah {d.status_by_nama} ({formatTanggalJam(d.status_at)})</>
                        )}
                      </div>

                      <div className="stack-row-actions">
                        {d.status === 'belum_dikerjakan' && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={isBusy}
                            onClick={() => handleDisposisiStatusChange(d.id, 'proses')}
                          >
                            Mulai Proses
                          </button>
                        )}

                        {d.status === 'proses' && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={isBusy}
                            onClick={() => handleDisposisiStatusChange(d.id, 'belum_dikerjakan')}
                          >
                            Kembalikan ke Belum Dikerjakan
                          </button>
                        )}

                        {d.status !== 'selesai' && isPenerima && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={isBusy}
                            onClick={() => handleDisposisiStatusChange(d.id, 'selesai')}
                          >
                            <CheckCircle2 size={14} aria-hidden="true" />
                            Tandai Selesai
                          </button>
                        )}

                        {d.status === 'selesai' && isPenerima && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={isBusy}
                            onClick={() => handleDisposisiStatusChange(d.id, 'proses')}
                          >
                            <RotateCcw size={14} aria-hidden="true" />
                            Buka Kembali
                          </button>
                        )}

                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setTlError('');
                            setTlUploadStatus('');
                            setTlDefaultDispId(d.id);
                            setTlModalOpen(true);
                          }}
                        >
                          <Plus size={14} aria-hidden="true" />
                          Tambah Laporan
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Laporan Tindak Lanjut */}
          <section className="panel" aria-labelledby="tl-heading">
            <div className="panel-header">
              <h2 id="tl-heading" className="panel-title">
                Laporan Tindak Lanjut ({tindakLanjut.length})
              </h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setTlError('');
                  setTlUploadStatus('');
                  setTlDefaultDispId('');
                  setTlModalOpen(true);
                }}
              >
                <Plus size={14} aria-hidden="true" />
                Tambah Laporan
              </button>
            </div>

            {tindakLanjut.length === 0 ? (
              <div className="panel-body">
                <p className="form-hint" style={{ margin: 0 }}>
                  Belum ada laporan tindak lanjut untuk dokumen ini.
                </p>
              </div>
            ) : (
              <div className="stack-list">
                {tindakLanjut.map((tl) => {
                  const relatedDisp = tl.disposisi_id ? dispById[tl.disposisi_id] : null;
                  const canDeleteTl = user?.role === 'admin' || tl.created_by === user?.id;
                  return (
                    <div key={tl.id} className="stack-row">
                      <div className="stack-row-head">
                        <div>
                          <strong>{tl.created_by_nama}</strong>
                          {relatedDisp && (
                            <span className="form-hint">
                              {' '}untuk disposisi {relatedDisp.penerima_nama}
                            </span>
                          )}
                        </div>
                        <div className="file-actions">
                          <span className="form-hint cell-nowrap">
                            {formatTanggalJam(tl.created_at)}
                          </span>
                          {canDeleteTl && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm btn-hapus"
                              onClick={() =>
                                setConfirmState({ open: true, type: 'tindaklanjut', target: tl })
                              }
                              aria-label="Hapus laporan tindak lanjut"
                              title="Hapus laporan"
                            >
                              <Trash2 size={13} aria-hidden="true" />
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>

                      {tl.isi && (
                        <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{tl.isi}</p>
                      )}

                      {tl.surat_balasan && (
                        <div className="form-hint">
                          Surat keluar balasan:{' '}
                          <Link to={`/persuratan/${tl.surat_balasan.id}`} className="table-link">
                            {tl.surat_balasan.nomor_surat} — {tl.surat_balasan.perihal}
                          </Link>
                        </div>
                      )}

                      {tl.files && tl.files.length > 0 && (
                        <ul className="picked-file-list">
                          {tl.files.map((f) => (
                            <li key={f.id || f.drive_file_id} className="picked-file-item">
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {f.nama}{' '}
                                <span className="form-hint">({formatUkuranFile(f.ukuran)})</span>
                              </span>
                              <div className="file-actions">
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => setPreviewFile(f)}
                                >
                                  <Eye size={13} aria-hidden="true" />
                                  Pratinjau
                                </button>
                                <a
                                  href={getDriveViewUrl(f.drive_file_id)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-ghost btn-sm"
                                >
                                  <ExternalLink size={13} aria-hidden="true" />
                                  Drive
                                </a>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="stack-row-actions">
                        <FileButton
                          onChange={(e) =>
                            handleFileUpload(e, 'tindaklanjut.uploadFile', { tindak_lanjut_id: tl.id })
                          }
                          disabled={Boolean(uploadingId)}
                        >
                          <Upload size={14} aria-hidden="true" />
                          {uploadingId === tl.id ? 'Mengunggah...' : 'Tambah File'}
                        </FileButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Kolom kanan: Komentar & Timeline Riwayat */}
        <div className="detail-col">
          <section className="panel" aria-labelledby="komentar-heading">
            <div className="panel-header">
              <h2 id="komentar-heading" className="panel-title">
                Komentar ({komentar.length})
              </h2>
            </div>

            {komentar.length === 0 ? (
              <div className="panel-body">
                <p className="form-hint" style={{ margin: 0 }}>
                  Belum ada diskusi pada dokumen ini.
                </p>
              </div>
            ) : (
              <div className="stack-list">
                {komentar.map((k) => {
                  const canDeleteKom = user?.role === 'admin' || k.created_by === user?.id;
                  return (
                    <div key={k.id} className="stack-row">
                      <div className="stack-row-head">
                        <strong>{k.created_by_nama}</strong>
                        <div className="file-actions">
                          <span className="form-hint cell-nowrap">
                            {k.sementara ? 'Mengirim...' : formatTanggalJam(k.created_at)}
                          </span>
                          {canDeleteKom && !k.sementara && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm btn-hapus"
                              onClick={() =>
                                setConfirmState({ open: true, type: 'komentar', target: k })
                              }
                              aria-label="Hapus komentar"
                              title="Hapus komentar"
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{k.isi}</p>
                    </div>
                  );
                })}
              </div>
            )}

            <form className="comment-form" onSubmit={handleKomentarSubmit}>
              <label htmlFor="komentar-input" className="form-label">
                Tambah Komentar
              </label>
              <textarea
                id="komentar-input"
                className="form-textarea"
                value={komentarText}
                onChange={(e) => setKomentarText(e.target.value)}
                placeholder="Tulis catatan atau koordinasi tim..."
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={!komentarText.trim()}
                >
                  <Send size={13} aria-hidden="true" />
                  Kirim Komentar
                </button>
              </div>
            </form>
          </section>

          <section className="panel" aria-labelledby="riwayat-heading">
            <div className="panel-header">
              <h2 id="riwayat-heading" className="panel-title">
                Riwayat Aktivitas
              </h2>
            </div>

            {riwayat.length === 0 ? (
              <div className="panel-body">
                <p className="form-hint" style={{ margin: 0 }}>
                  Belum ada catatan riwayat.
                </p>
              </div>
            ) : (
              <ol className="timeline-list">
                {riwayat.map((r) => (
                  <li key={r.id} className="timeline-item">
                    <p className="timeline-text">{r.ringkasan}</p>
                    <p className="timeline-meta">
                      {r.pelaku_nama} &middot; {formatTanggalJam(r.waktu)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>

      <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />

      <SuratFormModal
        open={editOpen}
        jenis={surat.jenis}
        initialData={surat}
        suratMasukOptions={suratMasukOptions}
        maxUploadMb={maxUploadMb}
        loading={editSaving}
        serverError={editError}
        onSubmit={handleEditSubmit}
        onClose={() => setEditOpen(false)}
      />

      <DisposisiFormModal
        open={dispModalOpen}
        initialData={editingDisp}
        defaultDeadline={surat.deadline}
        anggota={anggota}
        loading={dispSaving}
        serverError={dispError}
        onSubmit={handleDisposisiSubmit}
        onClose={() => setDispModalOpen(false)}
      />

      <TindakLanjutFormModal
        open={tlModalOpen}
        defaultDisposisiId={tlDefaultDispId}
        disposisiList={disposisi}
        suratKeluarOptions={suratKeluarOptions}
        maxUploadMb={maxUploadMb}
        loading={tlSaving}
        uploadStatusText={tlUploadStatus}
        serverError={tlError}
        onSubmit={handleTindakLanjutSubmit}
        onClose={() => setTlModalOpen(false)}
      />

      <ConfirmDialog
        open={confirmState.open}
        title={getConfirmTitle()}
        message={getConfirmMessage()}
        confirmLabel="Ya, Hapus"
        confirmVariant="danger"
        loading={confirmLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmState({ open: false, type: null, target: null })}
      />
    </>
  );
}
