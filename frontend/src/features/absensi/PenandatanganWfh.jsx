import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { apiRequest } from '../../api/client.js';
import { ErrorBanner, StatusNotice } from '../../components/Feedback.jsx';

const KOSONG = { koordinator_nama: '', koordinator_nip: '', koordinator_jabatan: '', atasan_nama: '', atasan_nip: '', atasan_jabatan: '' };

/**
 * Penandatangan PDF laporan WFH (admin). Koordinator menandatangani di kiri; bila pegawainya
 * sendiri koordinator, kiri otomatis diganti atasan.
 */
export default function PenandatanganWfh() {
  const [isi, setIsi] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  function dariServer({ penandatangan: t }) {
    return {
      koordinator_nama: t.koordinator.nama, koordinator_nip: t.koordinator.nip, koordinator_jabatan: t.koordinator.jabatan,
      atasan_nama: t.atasan.nama, atasan_nip: t.atasan.nip, atasan_jabatan: t.atasan.jabatan
    };
  }

  useEffect(() => {
    apiRequest('wfh.data', {}).then((res) => setIsi(dariServer(res)), (err) => {
      setIsi(KOSONG);
      setError(err.message || 'Gagal memuat penandatangan.');
    });
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      setIsi(dariServer(await apiRequest('wfh.penandatangan_simpan', isi)));
      setNotice({ type: 'success', message: 'Penandatangan laporan WFH disimpan.' });
    } catch (err) {
      setError(err.message || 'Gagal menyimpan penandatangan.');
    } finally {
      setSaving(false);
    }
  }

  const ubah = (kunci) => (e) => setIsi((lama) => ({ ...lama, [kunci]: e.target.value }));
  const kolom = (kunci, label, opsi = {}) => (
    <div className="form-field">
      <label htmlFor={`ttd-${kunci}`} className="form-label">{label}</label>
      <input id={`ttd-${kunci}`} className="form-input" value={isi[kunci]} onChange={ubah(kunci)} disabled={saving} {...opsi} />
    </div>
  );

  return (
    <section className="panel" aria-labelledby="ttd-wfh-heading">
      <div className="panel-header">
        <h2 id="ttd-wfh-heading" className="panel-title">Penandatangan Laporan WFH</h2>
      </div>
      <form onSubmit={handleSubmit} className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <ErrorBanner message={error} />
        {notice && <StatusNotice type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}
        {isi && (
          <>
            <div className="form-grid-2">
              {kolom('koordinator_nama', 'Koordinator: Nama')}
              {kolom('koordinator_nip', 'Koordinator: NIP', { inputMode: 'numeric' })}
            </div>
            {kolom('koordinator_jabatan', 'Koordinator: Tulisan di atas nama', { placeholder: 'Ketua Tim / Koordinator' })}
            <div className="form-grid-2">
              {kolom('atasan_nama', 'Atasan: Nama')}
              {kolom('atasan_nip', 'Atasan: NIP', { inputMode: 'numeric' })}
            </div>
            {kolom('atasan_jabatan', 'Atasan: Tulisan di atas nama', { placeholder: 'Atasan Langsung' })}
            <p className="form-hint" style={{ margin: 0 }}>
              Dipakai untuk laporan pegawai yang sendiri koordinator: tanda tangan kiri diganti atasan.
            </p>
            <div>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={14} aria-hidden="true" />
                {saving ? 'Menyimpan...' : 'Simpan Penandatangan'}
              </button>
            </div>
          </>
        )}
      </form>
    </section>
  );
}
