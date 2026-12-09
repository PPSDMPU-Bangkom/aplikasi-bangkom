import React, { useState } from 'react';
import { Eye, Trash2, Upload, X } from 'lucide-react';
import { apiRequest } from '../../api/client.js';
import { ConfirmDialog, ErrorBanner, Modal } from '../../components/Feedback.jsx';
import FileButton from '../../components/FileButton.jsx';
import { antrean } from '../../lib/antreanUnggah.js';
import { formatUkuranFile, formatTanggal, validateClientFile } from '../../lib/format.js';
import { kecilkanFoto } from '../../lib/gambar.js';
import { gabungItems } from './absensiConstants.js';

const SLOT = [['pagi', 'Absensi Pagi'], ['sore', 'Absensi Sore']];
const FOTO_ACCEPT = 'image/jpeg,image/png,.jpg,.jpeg,.png';

/**
 * Isi laporan harian kinerja untuk satu tanggal WFH: uraian, hasil, keterangan, dan foto absensi pagi/sore.
 * Foto dikecilkan di browser lalu diunggah di latar belakang (antrean), jadi formulir tidak menunggu.
 */
export default function LaporanWfhModal({ member, day, record, maxUploadMb, onPreviewFile, onSaved, onClose }) {
  const lap = record?.laporan || null;
  const [uraian, setUraian] = useState(lap?.uraian || '');
  const [hasil, setHasil] = useState(lap?.hasil || '');
  const [keterangan, setKeterangan] = useState(lap?.keterangan || '');
  const [dipilih, setDipilih] = useState({ pagi: null, sore: null });
  const [foto, setFoto] = useState({ pagi: lap?.pagi || null, sore: lap?.sore || null });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [konfirmasiHapus, setKonfirmasiHapus] = useState(false);

  function pilihFoto(slot, e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateClientFile(file, maxUploadMb);
    if (err || !/\.(jpe?g|png)$/i.test(file.name)) {
      setFormError(err || 'Foto absensi harus berformat JPG atau PNG.');
      return;
    }
    setFormError('');
    setDipilih((lama) => ({ ...lama, [slot]: file }));
  }

  async function hapusFoto(slot) {
    setSaving(true);
    setFormError('');
    try {
      await apiRequest('wfh.deleteFoto', { id: record.id, slot });
      setFoto((lama) => ({ ...lama, [slot]: null }));
      onSaved(null, (lama) => lama.map((x) => (x.id === record.id
        ? { ...x, laporan: { ...x.laporan, [slot]: null } } : x)));
    } catch (err) {
      setFormError(err.message || 'Gagal menghapus foto.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const res = await apiRequest('wfh.save', {
        user_id: member.id, tanggal: day.ymd, uraian, hasil, keterangan
      });
      for (const [slot] of SLOT) {
        if (!dipilih[slot]) continue;
        antrean.tambah({
          action: 'wfh.uploadFoto',
          data: { absensi_id: res.item.id, slot },
          files: [await kecilkanFoto(dipilih[slot], `WFH ${day.ymd} ${slot}.jpg`)],
          tempat: { teks: `Foto ${slot} WFH ${formatTanggal(day.ymd)}`, ke: '/absensi?tab=wfh' }
        });
      }
      onSaved({ type: 'success', message: `Laporan WFH ${formatTanggal(day.ymd)} berhasil disimpan.` },
        (lama, bulan) => gabungItems(lama, [res.item], bulan));
      onClose();
    } catch (err) {
      setFormError(err.message || 'Gagal menyimpan laporan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleHapus() {
    setSaving(true);
    try {
      await apiRequest('wfh.delete', { id: record.id });
      onSaved({ type: 'success', message: 'Laporan WFH dikosongkan. Foto dipindah ke Arsip.' },
        (lama) => lama.map((x) => (x.id === record.id ? { ...x, laporan: null } : x)));
      onClose();
    } catch (err) {
      setKonfirmasiHapus(false);
      setFormError(err.message || 'Gagal menghapus laporan.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Modal labelledBy="wfh-lap-title" busy={saving} onClose={onClose}>
        <div className="modal-header">
          <div>
            <h2 id="wfh-lap-title" className="modal-title">Laporan WFH</h2>
            <span className="form-hint">{member.nama} · {day.hariPenuh}, {formatTanggal(day.ymd)}</span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={saving} aria-label="Tutup dialog">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body modal-scroll-body">
            <ErrorBanner message={formError} />
            <div className="form-field">
              <label htmlFor="wfh-uraian" className="form-label">Uraian Kegiatan</label>
              <textarea id="wfh-uraian" className="form-textarea" required maxLength={500} value={uraian}
                onChange={(e) => setUraian(e.target.value)} disabled={saving}
                placeholder="Contoh: Revisi Dokumen Skema Passenger Handling yang sudah disepakati" />
            </div>
            <div className="form-field">
              <label htmlFor="wfh-hasil" className="form-label">Hasil Pekerjaan</label>
              <textarea id="wfh-hasil" className="form-textarea" required maxLength={500} value={hasil}
                onChange={(e) => setHasil(e.target.value)} disabled={saving}
                placeholder="Contoh: Terselesaikannya Revisi Dokumen Skema Passenger Handling" />
            </div>
            <div className="form-field">
              <label htmlFor="wfh-ket" className="form-label">Keterangan (opsional)</label>
              <input id="wfh-ket" className="form-input" maxLength={300} value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)} disabled={saving} />
            </div>

            <div className="form-grid-2">
              {SLOT.map(([slot, label]) => (
                <div className="form-field" key={slot}>
                  <span className="form-label">{label}</span>
                  {foto[slot] && !dipilih[slot] && (
                    <div className="file-actions">
                      <button type="button" className="btn btn-ghost btn-sm abs-bukti-nama" title={foto[slot].nama}
                        onClick={() => onPreviewFile(foto[slot])}>
                        <Eye size={13} aria-hidden="true" />
                        <span className="abs-bukti-teks">{foto[slot].nama}</span>
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm btn-hapus" onClick={() => hapusFoto(slot)}
                        disabled={saving} aria-label={`Hapus foto ${label}`}>
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <FileButton onChange={(e) => pilihFoto(slot, e)} multiple={false} accept={FOTO_ACCEPT} disabled={saving}>
                      <Upload size={14} aria-hidden="true" />
                      {foto[slot] || dipilih[slot] ? 'Ganti Foto' : 'Pilih Foto'}
                    </FileButton>
                    {dipilih[slot] && (
                      <span className="form-hint">
                        {dipilih[slot].name} ({formatUkuranFile(dipilih[slot].size)}){' '}
                        <button type="button" className="btn btn-ghost btn-sm btn-hapus" disabled={saving}
                          onClick={() => setDipilih((lama) => ({ ...lama, [slot]: null }))}
                          aria-label={`Batalkan pilihan foto ${label}`}>
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <span className="form-hint">
              Tangkapan layar absensi, JPG atau PNG. Diperkecil otomatis sebelum diunggah dan hanya bisa dibuka pemilik data dan admin.
            </span>
          </div>
          <div className="modal-footer">
            {lap && (
              <button type="button" className="btn btn-ghost btn-hapus" style={{ marginRight: 'auto' }}
                onClick={() => setKonfirmasiHapus(true)} disabled={saving}>
                <Trash2 size={14} aria-hidden="true" />
                Kosongkan Laporan
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={konfirmasiHapus}
        title="Kosongkan Laporan WFH?"
        message={`Laporan ${member.nama} tanggal ${formatTanggal(day.ymd)} beserta fotonya akan dihapus (foto dipindah ke Arsip). Status WFH tetap.`}
        confirmLabel="Ya, Kosongkan"
        confirmVariant="danger"
        loading={saving}
        onConfirm={handleHapus}
        onCancel={() => setKonfirmasiHapus(false)}
      />
    </>
  );
}
