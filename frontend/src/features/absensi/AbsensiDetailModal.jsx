import React, { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  Lock,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { apiRequest } from '../../api/client.js';
import {
  ConfirmDialog,
  ErrorBanner,
  Modal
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
  ABSENSI_STATUS_LIST,
  JENIS_CUTI_OPTIONS,
  STATUS_BOLEH_LIBUR,
  gabungItems,
  getStatusInfo
} from './absensiConstants.js';

/**
 * Modal untuk melihat detail, mengisi, mengubah, atau menghapus satu catatan absensi
 * (tanggal x anggota) langsung dari Kalender Tim atau daftar Rencana Saya.
 */
export default function AbsensiDetailModal({
  open,
  target,
  currentUser,
  maxUploadMb = 20,
  onPreviewFile,
  onSaved,
  onClose
}) {
  const [status, setStatus] = useState('WFO');
  const [jenisCuti, setJenisCuti] = useState('Tahunan');
  const [keterangan, setKeterangan] = useState('');
  const [termasukLibur, setTermasukLibur] = useState(false);
  const [pickedFile, setPickedFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [busyBukti, setBusyBukti] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const member = target?.member || null;
  const day = target?.day || null;
  const record = target?.record || null;

  const canEdit = Boolean(
    currentUser && member && (currentUser.role === 'admin' || currentUser.id === member.id)
  );
  const canViewPrivate = canEdit;
  const isNonWorking = Boolean(day && (day.isWeekend || day.isHoliday));

  useEffect(() => {
    if (!open || !target) {
      return;
    }
    setStatus(record?.status || (isNonWorking ? 'Dinas Luar' : 'WFO'));
    setJenisCuti(record?.jenis_cuti || 'Tahunan');
    setKeterangan(record?.keterangan || '');
    setTermasukLibur(isNonWorking);
    setPickedFile(null);
    setFormError('');
    setConfirmOpen(false);
  }, [open, target?.member?.id, target?.day?.ymd, record?.id]);

  if (!open || !member || !day) {
    return null;
  }

  const bolehLibur = STATUS_BOLEH_LIBUR.includes(status);
  const statusInfo = record ? getStatusInfo(record.status) : null;

  function handleFilePick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateClientFile(file, maxUploadMb);
    if (err) {
      setFormError(err);
      return;
    }
    setFormError('');
    setPickedFile(file);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isNonWorking && (!bolehLibur || !termasukLibur)) {
      setFormError(
        'Hari akhir pekan atau tanggal merah hanya dapat diisi untuk Dinas Luar atau Tugas Belajar dengan mencentang "Termasuk hari libur".'
      );
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const saveRes = await apiRequest('absensi.save', {
        user_id: member.id,
        tanggal_mulai: day.ymd,
        tanggal_selesai: day.ymd,
        status,
        jenis_cuti: status === 'Cuti' ? jenisCuti : '',
        keterangan: keterangan.trim(),
        termasuk_hari_libur: bolehLibur && termasukLibur
      });

      const warnings = [];
      if (saveRes.warning) {
        warnings.push(saveRes.warning);
      }

      let bukti = null;
      if (pickedFile && saveRes.ids?.length) {
        try {
          const base64 = await readFileAsBase64(pickedFile);
          const upRes = await apiRequest('absensi.uploadBukti', {
            absensi_ids: saveRes.ids,
            nama: pickedFile.name,
            content_base64: base64
          });
          bukti = upRes.bukti;
          if (upRes.warning) {
            warnings.push(upRes.warning);
          }
        } catch (uploadErr) {
          warnings.push(`Status tersimpan, tetapi bukti gagal diunggah: ${uploadErr.message}`);
        }
      }

      onSaved({
        type: warnings.length ? 'warning' : 'success',
        message: warnings.length
          ? warnings.join(' ')
          : `Rencana kehadiran ${member.nama} pada ${formatTanggal(day.ymd)} berhasil disimpan.`
      }, (lama, bulan) => gabungItems(lama, saveRes.items || [], bulan, bukti));
      onClose();
    } catch (err) {
      setFormError(err.message || 'Gagal menyimpan rencana kehadiran.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteBukti() {
    if (!record?.id) return;
    setBusyBukti(true);
    setFormError('');
    try {
      const res = await apiRequest('absensi.deleteBukti', { id: record.id });
      onSaved({
        type: res.warning ? 'warning' : 'success',
        message: res.warning || 'File bukti absensi berhasil dihapus dan dipindahkan ke Arsip.'
      }, (lama) => lama.map((x) => (x.id === record.id ? { ...x, bukti: null } : x)));
      onClose();
    } catch (err) {
      setFormError(err.message || 'Gagal menghapus bukti.');
    } finally {
      setBusyBukti(false);
    }
  }

  async function handleConfirmDelete() {
    if (!record?.id) return;
    setConfirmLoading(true);
    setFormError('');
    try {
      const res = await apiRequest('absensi.delete', { id: record.id });
      onSaved({
        type: res.warning ? 'warning' : 'success',
        message: res.warning || `Catatan absensi ${member.nama} pada ${formatTanggal(day.ymd)} dihapus.`
      }, (lama) => lama.filter((x) => x.id !== record.id));
      setConfirmOpen(false);
      onClose();
    } catch (err) {
      setFormError(err.message || 'Gagal menghapus catatan absensi.');
      setConfirmOpen(false);
    } finally {
      setConfirmLoading(false);
    }
  }

  return (
    <>
      <Modal
        labelledBy="abs-detail-title"
        busy={saving || busyBukti || confirmLoading}
        onClose={onClose}
      >
        <div className="modal-header">
          <div>
            <h2 id="abs-detail-title" className="modal-title">
              {member.nama}
            </h2>
            <span className="form-hint">
              {day.hariPenuh}, {formatTanggal(day.ymd)}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            disabled={saving || busyBukti}
            aria-label="Tutup dialog"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {canEdit ? (
          <form onSubmit={handleSubmit}>
            <div className="modal-body modal-scroll-body">
              <ErrorBanner message={formError} />

              {day.libur && (
                <div className="alert alert-warning">
                  <div className="alert-content">
                    <span>
                      {day.libur.jenis === 'cuti_bersama' ? 'Cuti Bersama' : 'Hari Libur Nasional'}:{' '}
                      <strong>{day.libur.nama}</strong>
                    </span>
                  </div>
                </div>
              )}

              {currentUser.id !== member.id && (
                <div className="form-hint">
                  Anda mengisi/mengubah atas nama <strong>{member.nama}</strong> sebagai Admin (tercatat di log).
                </div>
              )}

              <div className="form-field">
                <label htmlFor="abs-det-status" className="form-label">
                  Status Kehadiran
                </label>
                <select
                  id="abs-det-status"
                  className="form-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  disabled={saving}
                >
                  {ABSENSI_STATUS_LIST.map((s) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </select>
              </div>

              {status === 'Cuti' && (
                <div className="form-field">
                  <label htmlFor="abs-det-cuti" className="form-label">
                    Jenis Cuti
                  </label>
                  <select
                    id="abs-det-cuti"
                    className="form-select"
                    value={jenisCuti}
                    onChange={(e) => setJenisCuti(e.target.value)}
                    disabled={saving}
                  >
                    {JENIS_CUTI_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                  {jenisCuti === 'Tahunan' && (
                    <span className="form-hint">
                      Cuti Tahunan memotong saldo cuti hanya pada hari kerja.
                    </span>
                  )}
                </div>
              )}

              {isNonWorking && bolehLibur && (
                <label className="checkbox-item">
                  <input
                    type="checkbox"
                    checked={termasukLibur}
                    onChange={(e) => setTermasukLibur(e.target.checked)}
                    disabled={saving}
                  />
                  <span>Termasuk hari libur / akhir pekan</span>
                </label>
              )}

              <div className="form-field">
                <label htmlFor="abs-det-ket" className="form-label">
                  Keterangan (opsional)
                </label>
                <textarea
                  id="abs-det-ket"
                  className="form-textarea"
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  placeholder="Contoh: Rapat di Kemenhub, surat dokter, atau lokasi dinas luar"
                  disabled={saving}
                />
                <span className="form-hint">
                  Hanya dapat dilihat oleh pemilik data dan admin.
                </span>
              </div>

              <div className="form-field">
                <span className="form-label">Bukti Pendukung (opsional)</span>

                {record?.bukti && !pickedFile && (
                  <div className="picked-file-item" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                    <div style={{ minWidth: 0 }}>
                      <div className="file-name" title={record.bukti.nama}>
                        {record.bukti.nama}
                      </div>
                      <span className="form-hint">{formatUkuranFile(record.bukti.ukuran)}</span>
                    </div>
                    <div className="file-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onPreviewFile(record.bukti)}
                      >
                        <Eye size={13} aria-hidden="true" />
                        Pratinjau
                      </button>
                      <a
                        href={getDriveViewUrl(record.bukti.drive_file_id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost btn-sm"
                        title="Buka di Drive"
                      >
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                      <a
                        href={getDriveDownloadUrl(record.bukti.drive_file_id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost btn-sm"
                        title="Unduh"
                      >
                        <Download size={13} aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm btn-hapus"
                        onClick={handleDeleteBukti}
                        disabled={busyBukti || saving}
                        title="Hapus bukti"
                        aria-label="Hapus bukti"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <FileButton onChange={handleFilePick} multiple={false} disabled={saving || busyBukti}>
                    <Upload size={14} aria-hidden="true" />
                    {record?.bukti ? 'Ganti File Bukti' : 'Pilih File Bukti'}
                  </FileButton>
                  {pickedFile && (
                    <span className="form-hint">
                      Dipilih: {pickedFile.name} ({formatUkuranFile(pickedFile.size)})
                      {' '}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm btn-hapus"
                        onClick={() => setPickedFile(null)}
                        disabled={saving}
                      >
                        Batal
                      </button>
                    </span>
                  )}
                </div>
                <span className="form-hint">
                  Surat dokter, surat tugas, dsb. Hanya dapat dibuka pemilik data dan admin (maks. {maxUploadMb} MB).
                </span>
              </div>

              {record?.updated_at && (
                <span className="form-hint">
                  Terakhir diperbarui {formatTanggalJam(record.updated_at)}
                  {record.updated_by_nama ? ` oleh ${record.updated_by_nama}` : ''}.
                </span>
              )}
            </div>

            <div className="modal-footer">
              {record && (
                <button
                  type="button"
                  className="btn btn-ghost btn-hapus"
                  style={{ marginRight: 'auto' }}
                  onClick={() => setConfirmOpen(true)}
                  disabled={saving || busyBukti}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Hapus Catatan
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                disabled={saving || busyBukti}
              >
                Batal
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving || busyBukti}>
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="modal-body">
              {day.libur && (
                <div className="alert alert-warning">
                  <div className="alert-content">
                    <span>
                      {day.libur.jenis === 'cuti_bersama' ? 'Cuti Bersama' : 'Hari Libur Nasional'}:{' '}
                      <strong>{day.libur.nama}</strong>
                    </span>
                  </div>
                </div>
              )}

              <dl className="meta-list">
                <dt>Status</dt>
                <dd>
                  {record ? (
                    <span className={statusInfo.badgeClass}>
                      {record.status}
                      {record.status === 'Cuti' && record.jenis_cuti ? ` (${record.jenis_cuti})` : ''}
                    </span>
                  ) : day.isWorkingDay ? (
                    <span className="badge badge-belum">Belum diisi</span>
                  ) : (
                    <span className="form-hint">Hari libur / akhir pekan</span>
                  )}
                </dd>

                {record?.status === 'Cuti' && record?.jenis_cuti && (
                  <>
                    <dt>Jenis Cuti</dt>
                    <dd>{record.jenis_cuti}</dd>
                  </>
                )}
              </dl>

              {!canViewPrivate && (
                <div className="abs-private-note">
                  <Lock size={14} aria-hidden="true" />
                  <span>Keterangan dan file bukti hanya dapat dilihat oleh pemilik data dan admin.</span>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Tutup
              </button>
            </div>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        title="Hapus Catatan Kehadiran?"
        message={`Catatan ${record?.status || ''} milik ${member.nama} pada ${formatTanggal(day.ymd)} akan dihapus dan kembali menjadi "Belum diisi".`}
        confirmLabel="Ya, Hapus"
        confirmVariant="danger"
        loading={confirmLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
