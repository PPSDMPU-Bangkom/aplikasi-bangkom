import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { ErrorBanner, Modal } from '../../components/Feedback.jsx';
import { todayWibYmd } from '../../lib/format.js';
import { JENIS_KEGIATAN } from './kegiatanUtil.js';

const KOSONG = {
  nama: '', jenis: 'Diklat', tanggal_mulai: '', tanggal_selesai: '', tempat: '', jumlah_peserta: '', asal_peserta: '',
  deskripsi: '', panitia_ids: [], surat_ids: []
};

// Dipasang hanya saat dibuka, jadi isiannya tidak perlu disetel ulang.
export default function KegiatanFormModal({ awal, onSaved, onClose }) {
  const [isi, setIsi] = useState(() => (awal
    ? { ...KOSONG, ...awal, jumlah_peserta: awal.jumlah_peserta ?? '', panitia_ids: awal.panitia.map((p) => p.id), surat_ids: awal.surat.map((s) => s.id) }
    : { ...KOSONG, tanggal_mulai: todayWibYmd() }));
  const [anggota, setAnggota] = useState(() => dataTerakhir('anggota.list')?.items || []);
  const [surat, setSurat] = useState(() => dataTerakhir('surat.list', { jenis: '' })?.items || []);
  const [galat, setGalat] = useState('');
  const [menyimpan, setMenyimpan] = useState(false);
  const namaRef = useRef(null);

  // autoFocus tidak jalan di dalam dialog: showModal() memindahkan fokus ke tombol pertama.
  useEffect(() => {
    const t = window.setTimeout(() => namaRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    apiRequest('anggota.list').then((d) => setAnggota(d.items), (e) => setGalat(e.message));
    apiRequest('surat.list', { jenis: '' }).then((d) => setSurat(d.items), (e) => setGalat(e.message));
  }, []);

  const ubah = (kunci) => (e) => setIsi((s) => ({ ...s, [kunci]: e.target.value }));
  const pilih = (kunci, id) => (e) => setIsi((s) => ({
    ...s, [kunci]: e.target.checked ? [...s[kunci], id] : s[kunci].filter((x) => x !== id)
  }));

  async function simpan(e) {
    e.preventDefault();
    setMenyimpan(true);
    setGalat('');
    try {
      const { item } = await apiRequest('kegiatan.save', { ...isi, id: awal?.id || '' });
      onSaved(item);
    } catch (err) {
      setGalat(err.message || 'Gagal menyimpan kegiatan.');
      setMenyimpan(false);
    }
  }

  const input = (kunci, label, props) => (
    <div className="form-field">
      <label htmlFor={`kegiatan-${kunci}`} className="form-label">{label}</label>
      <input id={`kegiatan-${kunci}`} className="form-input" value={isi[kunci]} onChange={ubah(kunci)} disabled={menyimpan} {...props} />
    </div>
  );

  // Anggota nonaktif hanya tampil bila sudah tercatat sebagai panitia.
  const pilihanAnggota = anggota.filter((a) => a.aktif || isi.panitia_ids.includes(a.id));
  const labelSurat = (s) => `${s.nomor_surat} - ${s.perihal}`;

  return (
    <Modal labelledBy="kegiatan-form-title" busy={menyimpan} onClose={onClose}>
      <div className="modal-wide">
        <div className="modal-header">
          <h2 id="kegiatan-form-title" className="modal-title">{awal ? 'Ubah kegiatan' : 'Tambah kegiatan'}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={menyimpan} aria-label="Tutup form">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={simpan}>
          <div className="modal-body modal-scroll-body">
            <ErrorBanner message={galat} />
            {input('nama', 'Nama kegiatan', { required: true, maxLength: 200, ref: namaRef })}
            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="kegiatan-jenis" className="form-label">Jenis</label>
                <select id="kegiatan-jenis" className="form-select" value={isi.jenis} onChange={ubah('jenis')} disabled={menyimpan}>
                  {JENIS_KEGIATAN.map((j) => <option key={j} value={j}>{j}</option>)}
                </select>
              </div>
              {input('tempat', 'Tempat', { maxLength: 300 })}
              {input('tanggal_mulai', 'Tanggal mulai', { type: 'date', required: true })}
              {input('tanggal_selesai', 'Tanggal selesai (opsional)', { type: 'date', min: isi.tanggal_mulai })}
              {input('jumlah_peserta', 'Jumlah peserta', { type: 'number', min: 0, max: 999999, inputMode: 'numeric' })}
              {input('asal_peserta', 'Asal peserta (instansi)', { maxLength: 300, placeholder: 'Contoh: UPT Bandara, LSP' })}
            </div>

            <fieldset className="agenda-fieldset" disabled={menyimpan}>
              <legend className="form-label">Panitia dari Bangkom</legend>
              <div className="checkbox-list">
                {pilihanAnggota.map((a) => (
                  <label key={a.id} className="checkbox-item">
                    <input type="checkbox" checked={isi.panitia_ids.includes(a.id)} onChange={pilih('panitia_ids', a.id)} />
                    {a.nama}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="agenda-fieldset" disabled={menyimpan}>
              <legend className="form-label">Surat terkait (opsional)</legend>
              <div className="checkbox-list kegiatan-surat-list">
                {/* Surat yang sudah terhubung tetap tampil walau daftar surat belum termuat. */}
                {(awal?.surat || []).filter((s) => !surat.some((x) => x.id === s.id)).concat(surat).map((s) => (
                  <label key={s.id} className="checkbox-item">
                    <input type="checkbox" checked={isi.surat_ids.includes(s.id)} onChange={pilih('surat_ids', s.id)} />
                    {labelSurat(s)}
                  </label>
                ))}
                {!surat.length && !awal?.surat?.length && <p className="form-hint">Belum ada surat.</p>}
              </div>
            </fieldset>

            <div className="form-field">
              <label htmlFor="kegiatan-deskripsi" className="form-label">Catatan (opsional)</label>
              <textarea id="kegiatan-deskripsi" className="form-textarea" rows={3} maxLength={5000}
                value={isi.deskripsi} onChange={ubah('deskripsi')} disabled={menyimpan} />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={menyimpan}>Batal</button>
            <button type="submit" className="btn btn-primary" disabled={menyimpan}>{menyimpan ? 'Menyimpan…' : 'Simpan'}</button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
