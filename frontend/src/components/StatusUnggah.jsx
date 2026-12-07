import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, LoaderCircle, X } from 'lucide-react';
import { antrean } from '../lib/antreanUnggah.js';

export function useAntrean() {
  return useSyncExternalStore(antrean.langgan, antrean.keadaan);
}

// Muat ulang data halaman setiap kali satu file selesai diproses.
export function useSaatUnggahSelesai(muat) {
  const { selesai } = useAntrean();
  const terakhir = useRef(selesai);
  useEffect(() => {
    if (terakhir.current !== selesai) {
      terakhir.current = selesai;
      muat();
    }
  }, [selesai, muat]);
}

// Panel pojok kanan bawah: progres, hasil, dan kegagalan unggah. Dipasang sekali di AppLayout.
export default function StatusUnggah() {
  const { antre, berhasil, pesan } = useAntrean();
  const sibuk = antre.length > 0;

  // Browser meminta konfirmasi bila tab ditutup selagi masih mengunggah.
  useEffect(() => {
    if (!sibuk) return undefined;
    const tahan = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', tahan);
    return () => window.removeEventListener('beforeunload', tahan);
  }, [sibuk]);

  // Kabar sukses hilang sendiri; kegagalan menunggu ditutup pengguna.
  useEffect(() => {
    if (sibuk || !berhasil) return undefined;
    const waktu = setTimeout(antrean.rapikan, 6000);
    return () => clearTimeout(waktu);
  }, [sibuk, berhasil]);

  if (!sibuk && !berhasil && !pesan.length) {
    return null;
  }

  return (
    <div className="unggah-panel no-print">
      {pesan.map((p) => {
        const gagal = p.jenis === 'gagal';
        return (
          <div key={p.id} className={gagal ? 'alert alert-error' : 'alert alert-warning'} role="alert">
            <div className="alert-content">
              <AlertCircle size={16} aria-hidden="true" />
              <span>
                <strong>{p.nama}</strong> {gagal ? 'gagal diunggah.' : 'terunggah, tetapi:'} {p.teks}{' '}
                <Link to={p.tempat.ke} className="unggah-tautan">
                  {gagal ? 'Unggah ulang di' : 'Periksa di'} {p.tempat.teks}
                </Link>
              </span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => antrean.tutup(p.id)}
              aria-label={`Tutup pemberitahuan ${p.nama}`}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        );
      })}

      {sibuk && (
        <div className="unggah-proses" role="status">
          <LoaderCircle size={18} className="unggah-putar" aria-hidden="true" />
          <div>
            <strong>Mengunggah {antre[0].file.name}</strong>
            <span className="form-hint">
              {antre.length > 1 ? `${antre.length - 1} file lagi menunggu. ` : ''}
              Jangan tutup tab ini.
            </span>
          </div>
        </div>
      )}

      {!sibuk && berhasil > 0 && (
        <div className="alert alert-success" role="status">
          <div className="alert-content">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{berhasil} file selesai diunggah.</span>
          </div>
        </div>
      )}
    </div>
  );
}
