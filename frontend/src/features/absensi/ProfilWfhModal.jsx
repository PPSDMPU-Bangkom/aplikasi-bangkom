import React, { useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest } from '../../api/client.js';
import { ErrorBanner, Modal } from '../../components/Feedback.jsx';

const STATUS_PEGAWAI = ['PNS', 'CPNS', 'PPPK'];

/**
 * Data diri untuk kop laporan WFH (NIP, pangkat/golongan, jabatan, bagian, subbagian).
 * Pemilik atau admin yang mengisi; tampil di PDF dan tidak dilihat anggota lain.
 */
export default function ProfilWfhModal({ member, profil, onSaved, onClose }) {
  const [isi, setIsi] = useState({ ...profil });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const ubah = (kunci) => (e) => setIsi((lama) => ({ ...lama, [kunci]: e.target.value }));
  const pilihanStatus = STATUS_PEGAWAI.includes(isi.status) ? STATUS_PEGAWAI : [isi.status, ...STATUS_PEGAWAI];

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const res = await apiRequest('wfh.profil_simpan', { user_id: member.id, ...isi });
      onSaved(res.profil);
      onClose();
    } catch (err) {
      setFormError(err.message || 'Gagal menyimpan data diri.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal labelledBy="wfh-profil-title" busy={saving} onClose={onClose}>
      <div className="modal-header">
        <div>
          <h2 id="wfh-profil-title" className="modal-title">Data Diri Laporan WFH</h2>
          <span className="form-hint">{member.nama}</span>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={saving} aria-label="Tutup dialog">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <form onSubmit={handleSubmit}>
        <div className="modal-body modal-scroll-body">
          <ErrorBanner message={formError} />
          <div className="form-field">
            <label htmlFor="wfh-nip" className="form-label">NIP</label>
            <input id="wfh-nip" className="form-input" inputMode="numeric" autoComplete="off" value={isi.nip}
              onChange={ubah('nip')} disabled={saving} />
          </div>
          <div className="form-grid-2">
            <div className="form-field">
              <label htmlFor="wfh-status" className="form-label">Status</label>
              <select id="wfh-status" className="form-select" value={isi.status} onChange={ubah('status')} disabled={saving}>
                {pilihanStatus.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="wfh-pangkat" className="form-label">Pangkat/Gol</label>
              <input id="wfh-pangkat" className="form-input" placeholder="Contoh: II/d" value={isi.pangkat_gol}
                onChange={ubah('pangkat_gol')} disabled={saving} />
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="wfh-jabatan" className="form-label">Jabatan</label>
            <input id="wfh-jabatan" className="form-input" value={isi.jabatan} onChange={ubah('jabatan')} disabled={saving} />
          </div>
          <div className="form-grid-2">
            <div className="form-field">
              <label htmlFor="wfh-bagian" className="form-label">Bagian</label>
              <input id="wfh-bagian" className="form-input" value={isi.bagian} onChange={ubah('bagian')} disabled={saving} />
            </div>
            <div className="form-field">
              <label htmlFor="wfh-subbagian" className="form-label">Subbagian</label>
              <input id="wfh-subbagian" className="form-input" value={isi.subbagian} onChange={ubah('subbagian')} disabled={saving} />
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Batal</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
        </div>
      </form>
    </Modal>
  );
}
