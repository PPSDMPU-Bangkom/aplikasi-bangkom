import React, { useEffect, useRef, useState } from 'react';
import { Trash2, Upload, X } from 'lucide-react';
import { ErrorBanner, Modal } from '../../components/Feedback.jsx';
import FileButton from '../../components/FileButton.jsx';
import {
  formatUkuranFile,
  todayWibYmd,
  validateClientFile
} from '../../lib/format.js';
import {
  JENIS_LABEL_MAP,
  SIFAT_OPTIONS,
  getAsalTujuanLabel
} from './suratConstants.js';

export default function SuratFormModal({
  open,
  jenis,
  initialData,
  suratMasukOptions = [],
  maxUploadMb = 20,
  loading,
  serverError,
  onSubmit,
  onClose
}) {
  const isEdit = Boolean(initialData);
  const activeJenis = initialData?.jenis || jenis || 'masuk';
  const isMasukKeluar = activeJenis === 'masuk' || activeJenis === 'keluar';

  const [nomorSurat, setNomorSurat] = useState('');
  const [noAgenda, setNoAgenda] = useState('');
  const [tanggalSurat, setTanggalSurat] = useState('');
  const [tanggalTerimaKirim, setTanggalTerimaKirim] = useState('');
  const [asalTujuan, setAsalTujuan] = useState('');
  const [perihal, setPerihal] = useState('');
  const [ringkasan, setRingkasan] = useState('');
  const [sifat, setSifat] = useState('Biasa');
  const [deadline, setDeadline] = useState('');
  const [balasanDariId, setBalasanDariId] = useState('');
  const [files, setFiles] = useState([]);
  const [formError, setFormError] = useState('');

  const nomorRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const today = todayWibYmd();
    setNomorSurat(initialData?.nomor_surat || '');
    setNoAgenda(initialData?.no_agenda || '');
    setTanggalSurat(initialData?.tanggal_surat || today);
    setTanggalTerimaKirim(
      initialData?.tanggal_terima_kirim || (isMasukKeluar ? today : '')
    );
    setAsalTujuan(initialData?.asal_tujuan || '');
    setPerihal(initialData?.perihal || '');
    setRingkasan(initialData?.ringkasan || '');
    setSifat(initialData?.sifat || 'Biasa');
    setDeadline(initialData?.deadline || '');
    setBalasanDariId(initialData?.balasan_dari_id || '');
    setFiles([]);
    setFormError('');
    window.setTimeout(() => nomorRef.current?.focus(), 0);
    // Sengaja hanya bergantung pada ID: muat ulang di belakang tidak boleh menghapus ketikan.
  }, [open, initialData?.id]);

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

  function removePickedFile(index) {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!nomorSurat.trim()) {
      setFormError('Nomor surat wajib diisi.');
      return;
    }
    if (!tanggalSurat) {
      setFormError('Tanggal surat wajib diisi.');
      return;
    }
    if (isMasukKeluar && !tanggalTerimaKirim) {
      setFormError(
        activeJenis === 'masuk'
          ? 'Tanggal diterima wajib diisi.'
          : 'Tanggal dikirim wajib diisi.'
      );
      return;
    }
    if (isMasukKeluar && !asalTujuan.trim()) {
      setFormError(
        activeJenis === 'masuk' ? 'Asal surat wajib diisi.' : 'Tujuan surat wajib diisi.'
      );
      return;
    }
    if (!perihal.trim()) {
      setFormError('Perihal wajib diisi.');
      return;
    }

    setFormError('');
    onSubmit({
      id: initialData?.id,
      jenis: activeJenis,
      nomor_surat: nomorSurat.trim(),
      no_agenda: noAgenda.trim(),
      tanggal_surat: tanggalSurat,
      tanggal_terima_kirim: isMasukKeluar ? tanggalTerimaKirim : '',
      asal_tujuan: asalTujuan.trim(),
      perihal: perihal.trim(),
      ringkasan: ringkasan.trim(),
      sifat,
      deadline: deadline || '',
      balasan_dari_id: activeJenis === 'keluar' ? balasanDariId : '',
      files
    });
  }

  const jenisLabel = JENIS_LABEL_MAP[activeJenis] || 'Dokumen';

  return (
    <Modal labelledBy="surat-modal-title" busy={loading} onClose={onClose}>
      <div className="modal-wide">
        <div className="modal-header">
          <h2 id="surat-modal-title" className="modal-title">
            {isEdit ? `Ubah ${jenisLabel}` : `Catat ${jenisLabel}`}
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

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="surat-nomor" className="form-label">
                  Nomor Surat
                </label>
                <input
                  ref={nomorRef}
                  id="surat-nomor"
                  type="text"
                  className="form-input"
                  value={nomorSurat}
                  onChange={(e) => setNomorSurat(e.target.value)}
                  placeholder="Contoh: UM.002/12/4/PPSDMPU-2026"
                  required
                  disabled={loading}
                />
              </div>

              <div className="form-field">
                <label htmlFor="surat-agenda" className="form-label">
                  Nomor Agenda (opsional)
                </label>
                <input
                  id="surat-agenda"
                  type="text"
                  className="form-input"
                  value={noAgenda}
                  onChange={(e) => setNoAgenda(e.target.value)}
                  placeholder="Isi manual jika ada"
                  disabled={loading}
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="surat-tgl" className="form-label">
                  Tanggal Surat
                </label>
                <input
                  id="surat-tgl"
                  type="date"
                  className="form-input"
                  value={tanggalSurat}
                  onChange={(e) => setTanggalSurat(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              {isMasukKeluar ? (
                <div className="form-field">
                  <label htmlFor="surat-tgl-tk" className="form-label">
                    {activeJenis === 'masuk' ? 'Tanggal Diterima' : 'Tanggal Dikirim'}
                  </label>
                  <input
                    id="surat-tgl-tk"
                    type="date"
                    className="form-input"
                    value={tanggalTerimaKirim}
                    onChange={(e) => setTanggalTerimaKirim(e.target.value)}
                    required
                    disabled={loading}
                  />
                </div>
              ) : (
                <div className="form-field">
                  <label htmlFor="surat-sifat" className="form-label">
                    Sifat
                  </label>
                  <select
                    id="surat-sifat"
                    className="form-select"
                    value={sifat}
                    onChange={(e) => setSifat(e.target.value)}
                    disabled={loading}
                  >
                    {SIFAT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="surat-asal-tujuan" className="form-label">
                  {getAsalTujuanLabel(activeJenis)}
                </label>
                <input
                  id="surat-asal-tujuan"
                  type="text"
                  className="form-input"
                  value={asalTujuan}
                  onChange={(e) => setAsalTujuan(e.target.value)}
                  placeholder={
                    activeJenis === 'masuk'
                      ? 'Instansi atau unit pengirim'
                      : activeJenis === 'keluar'
                        ? 'Instansi atau unit tujuan'
                        : 'Unit terkait'
                  }
                  required={isMasukKeluar}
                  disabled={loading}
                />
              </div>

              <div className="form-field">
                <label htmlFor="surat-deadline" className="form-label">
                  Deadline (opsional)
                </label>
                <input
                  id="surat-deadline"
                  type="date"
                  className="form-input"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  disabled={loading}
                />
              </div>
            </div>

            {isMasukKeluar && (
              <div className="form-grid-2">
                <div className="form-field">
                  <label htmlFor="surat-sifat-mk" className="form-label">
                    Sifat
                  </label>
                  <select
                    id="surat-sifat-mk"
                    className="form-select"
                    value={sifat}
                    onChange={(e) => setSifat(e.target.value)}
                    disabled={loading}
                  >
                    {SIFAT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>

                {activeJenis === 'keluar' && (
                  <div className="form-field">
                    <label htmlFor="surat-balasan" className="form-label">
                      Balasan dari Surat Masuk (opsional)
                    </label>
                    <select
                      id="surat-balasan"
                      className="form-select"
                      value={balasanDariId}
                      onChange={(e) => setBalasanDariId(e.target.value)}
                      disabled={loading}
                    >
                      <option value="">Bukan balasan surat masuk</option>
                      {suratMasukOptions.map((sm) => (
                        <option key={sm.id} value={sm.id}>
                          {sm.nomor_surat} — {sm.perihal}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div className="form-field">
              <label htmlFor="surat-perihal" className="form-label">
                Perihal
              </label>
              <input
                id="surat-perihal"
                type="text"
                className="form-input"
                value={perihal}
                onChange={(e) => setPerihal(e.target.value)}
                placeholder="Ringkas dan jelas"
                required
                disabled={loading}
              />
            </div>

            <div className="form-field">
              <label htmlFor="surat-ringkasan" className="form-label">
                Ringkasan Isi (opsional)
              </label>
              <textarea
                id="surat-ringkasan"
                className="form-textarea"
                value={ringkasan}
                onChange={(e) => setRingkasan(e.target.value)}
                placeholder="Catatan singkat isi dokumen"
                disabled={loading}
              />
            </div>

            {!isEdit && (
              <div className="form-field">
                <span className="form-label">File Dokumen &amp; Lampiran (opsional)</span>
                <div>
                  <FileButton onChange={handleFilePick} disabled={loading}>
                    <Upload size={14} aria-hidden="true" />
                    Pilih File
                  </FileButton>
                </div>
                <span className="form-hint">
                  PDF, JPG, PNG, Word, Excel, atau PowerPoint. Maksimal {maxUploadMb} MB per file.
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
                          onClick={() => removePickedFile(idx)}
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
            )}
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
              {loading ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan Dokumen'}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
