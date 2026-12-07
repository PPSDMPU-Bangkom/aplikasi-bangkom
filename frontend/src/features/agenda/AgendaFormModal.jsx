import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { ErrorBanner, Modal } from '../../components/Feedback.jsx';
import { todayWibYmd } from '../../lib/format.js';
import { JENIS_AGENDA } from './agendaUtil.js';

const KOSONG = {
  judul: '', jenis: 'Rapat', tanggal_mulai: '', tanggal_selesai: '', jam_mulai: '', jam_selesai: '',
  lokasi: '', luar_kantor: false, deskripsi: '', surat_id: '', peserta_ids: []
};

// Dipasang hanya saat dibuka, jadi isiannya tidak perlu disetel ulang.
export default function AgendaFormModal({ awal, onSaved, onClose }) {
  const [isi, setIsi] = useState(() => (awal
    ? { ...KOSONG, ...awal, surat_id: awal.surat?.id || '', peserta_ids: awal.peserta.map((p) => p.id) }
    : { ...KOSONG, tanggal_mulai: todayWibYmd() }));
  const [anggota, setAnggota] = useState(() => dataTerakhir('anggota.list')?.items || []);
  const [surat, setSurat] = useState(() => dataTerakhir('surat.list', { jenis: 'masuk' })?.items || []);
  const [galat, setGalat] = useState('');
  const [menyimpan, setMenyimpan] = useState(false);
  const judulRef = useRef(null);

  // autoFocus tidak jalan di dalam dialog: showModal() memindahkan fokus ke tombol pertama.
  useEffect(() => {
    const t = window.setTimeout(() => judulRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    apiRequest('anggota.list').then((d) => setAnggota(d.items), (e) => setGalat(e.message));
    apiRequest('surat.list', { jenis: 'masuk' }).then((d) => setSurat(d.items), (e) => setGalat(e.message));
  }, []);

  const ubah = (kunci) => (e) => setIsi((s) => ({ ...s, [kunci]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const pilihPeserta = (id) => (e) => setIsi((s) => ({
    ...s,
    peserta_ids: e.target.checked ? [...s.peserta_ids, id] : s.peserta_ids.filter((x) => x !== id)
  }));

  async function simpan(e) {
    e.preventDefault();
    setMenyimpan(true);
    setGalat('');
    try {
      const { item } = await apiRequest('agenda.save', { ...isi, id: awal?.id || '' });
      onSaved(item);
    } catch (err) {
      setGalat(err.message || 'Gagal menyimpan kegiatan.');
      setMenyimpan(false);
    }
  }

  const input = (kunci, label, props) => (
    <div className="form-field">
      <label htmlFor={`agenda-${kunci}`} className="form-label">{label}</label>
      <input id={`agenda-${kunci}`} className="form-input" value={isi[kunci]} onChange={ubah(kunci)} disabled={menyimpan} {...props} />
    </div>
  );

  // Anggota nonaktif hanya tampil bila sudah menjadi peserta.
  const pilihan = anggota.filter((a) => a.aktif || isi.peserta_ids.includes(a.id));

  return (
    <Modal labelledBy="agenda-form-title" busy={menyimpan} onClose={onClose}>
      <div className="modal-wide">
        <div className="modal-header">
          <h2 id="agenda-form-title" className="modal-title">{awal ? 'Ubah kegiatan' : 'Tambah kegiatan'}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={menyimpan} aria-label="Tutup form">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={simpan}>
          <div className="modal-body modal-scroll-body">
            <ErrorBanner message={galat} />
            {input('judul', 'Judul kegiatan', { required: true, maxLength: 200, ref: judulRef })}
            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="agenda-jenis" className="form-label">Jenis</label>
                <select id="agenda-jenis" className="form-select" value={isi.jenis} onChange={ubah('jenis')} disabled={menyimpan}>
                  {JENIS_AGENDA.map((j) => <option key={j} value={j}>{j}</option>)}
                </select>
              </div>
              {input('lokasi', 'Tempat atau tautan rapat', { maxLength: 300 })}
            </div>
            <div className="form-grid-2">
              {input('tanggal_mulai', 'Tanggal mulai', { type: 'date', required: true })}
              {input('tanggal_selesai', 'Tanggal selesai (opsional)', { type: 'date', min: isi.tanggal_mulai })}
              {input('jam_mulai', 'Jam mulai (opsional)', { type: 'time' })}
              {input('jam_selesai', 'Jam selesai (opsional)', { type: 'time' })}
            </div>
            <label className="checkbox-item">
              <input type="checkbox" checked={isi.luar_kantor} onChange={ubah('luar_kantor')} disabled={menyimpan} />
              Kegiatan di luar kantor
            </label>

            <fieldset className="agenda-fieldset" disabled={menyimpan}>
              <legend className="form-label">Peserta</legend>
              <div className="checkbox-list">
                {pilihan.map((a) => (
                  <label key={a.id} className="checkbox-item">
                    <input type="checkbox" checked={isi.peserta_ids.includes(a.id)} onChange={pilihPeserta(a.id)} />
                    {a.nama}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="form-field">
              <label htmlFor="agenda-surat" className="form-label">Surat undangan (opsional)</label>
              <select id="agenda-surat" className="form-select" value={isi.surat_id} onChange={ubah('surat_id')} disabled={menyimpan}>
                <option value="">Tidak ada</option>
                {/* Pilihan lama tetap ada walau daftar surat belum termuat. */}
                {awal?.surat && !surat.some((s) => s.id === awal.surat.id) && (
                  <option value={awal.surat.id}>{awal.surat.nomor_surat}</option>
                )}
                {surat.map((s) => <option key={s.id} value={s.id}>{s.nomor_surat} - {s.perihal}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="agenda-deskripsi" className="form-label">Catatan (opsional)</label>
              <textarea id="agenda-deskripsi" className="form-textarea" rows={3} maxLength={5000}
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
