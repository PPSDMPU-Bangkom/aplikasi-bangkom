import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest } from '../../api/client.js';
import { ErrorBanner, Modal } from '../../components/Feedback.jsx';
import { MODUL } from './modul.js';

// Dipasang hanya saat dibuka, jadi isiannya tidak perlu disetel ulang.
export default function PustakaFormModal({ modul, kategori, awal, onSaved, onClose }) {
  const cfg = MODUL[modul];
  const [isi, setIsi] = useState(() => ({
    judul: awal?.judul || '',
    kategori: awal?.kategori || kategori[0],
    data: awal?.data || (modul === 'regulasi' ? { status: 'Berlaku' } : {})
  }));
  const [galat, setGalat] = useState('');
  const [menyimpan, setMenyimpan] = useState(false);
  const judulRef = useRef(null);

  // autoFocus tidak jalan di dalam dialog: showModal() memindahkan fokus ke tombol pertama.
  useEffect(() => {
    const t = window.setTimeout(() => judulRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, []);

  const ubahData = (kunci) => (e) => setIsi((s) => ({ ...s, data: { ...s.data, [kunci]: e.target.value } }));
  // Kategori lama yang sudah dibuang admin tetap bisa dipilih untuk data ini.
  const pilihan = kategori.includes(isi.kategori) ? kategori : [isi.kategori, ...kategori];

  async function simpan(e) {
    e.preventDefault();
    setMenyimpan(true);
    setGalat('');
    try {
      const { item } = await apiRequest('pustaka.save', { ...isi, modul, id: awal?.id || '' });
      onSaved(item);
    } catch (err) {
      setGalat(err.message || 'Gagal menyimpan.');
      setMenyimpan(false);
    }
  }

  function input([kunci, label, { type = 'text', options, hint, ...props }]) {
    const id = `pustaka-${kunci}`;
    const umum = { id, value: isi.data[kunci] || '', onChange: ubahData(kunci), disabled: menyimpan, ...props };
    return (
      <div key={kunci} className={type === 'textarea' ? 'form-field pustaka-lebar' : 'form-field'}>
        <label htmlFor={id} className="form-label">{label}</label>
        {type === 'textarea' ? (
          <textarea className="form-textarea" rows={3} maxLength={5000} {...umum} />
        ) : type === 'select' ? (
          <select className="form-select" {...umum}>
            {options.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : (
          <input type={type} className="form-input" maxLength={200} {...umum} />
        )}
        {hint && <span className="form-hint">{hint}</span>}
      </div>
    );
  }

  return (
    <Modal labelledBy="pustaka-form-title" busy={menyimpan} onClose={onClose}>
      <div className="modal-wide">
        <div className="modal-header">
          <h2 id="pustaka-form-title" className="modal-title">{awal ? 'Ubah' : 'Tambah'} {cfg.benda}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={menyimpan} aria-label="Tutup form">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={simpan}>
          <div className="modal-body modal-scroll-body">
            <ErrorBanner message={galat} />
            <div className="form-field">
              <label htmlFor="pustaka-judul" className="form-label">{cfg.labelJudul}</label>
              <input ref={judulRef} id="pustaka-judul" className="form-input" required maxLength={200} disabled={menyimpan}
                value={isi.judul} onChange={(e) => setIsi((s) => ({ ...s, judul: e.target.value }))} />
            </div>
            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="pustaka-kategori" className="form-label">Kategori</label>
                <select id="pustaka-kategori" className="form-select" disabled={menyimpan}
                  value={isi.kategori} onChange={(e) => setIsi((s) => ({ ...s, kategori: e.target.value }))}>
                  {pilihan.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </div>
              {cfg.isian.map(input)}
            </div>
            {cfg.adaFile && !awal && <p className="form-hint">File diunggah setelah data ini disimpan.</p>}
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
