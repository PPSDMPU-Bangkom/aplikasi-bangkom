import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PustakaPage from '../pustaka/PustakaPage.jsx';
import ArsipOtomatis from './ArsipOtomatis.jsx';
import './bankdokumen.css';

// Dua tampilan: arsip otomatis (surat dan kegiatan) dan template buatan sendiri (halaman lama).
export default function BankDokumenPage() {
  const [params] = useSearchParams();
  // Tautan hasil pencarian (?buka=) menuju dokumen template.
  const [tampilan, setTampilan] = useState(params.get('buka') ? 'template' : 'arsip');

  return (
    <>
      <div className="view-toggle bank-tab" role="group" aria-label="Tampilan Bank Dokumen">
        {[['arsip', 'Arsip Surat & Kegiatan'], ['template', 'Template & Dokumen Lain']].map(([k, label]) => (
          <button key={k} type="button" aria-pressed={tampilan === k}
            className={tampilan === k ? 'view-toggle-btn active' : 'view-toggle-btn'} onClick={() => setTampilan(k)}>
            {label}
          </button>
        ))}
      </div>
      {tampilan === 'arsip' ? (
        <>
          <div className="page-header">
            <div>
              <h1 className="page-title">Bank Dokumen</h1>
              <p className="page-subtitle">Semua file surat, tindak lanjut, dan kegiatan, tersusun per tahun dan jenis. Unggah lewat surat atau kegiatannya.</p>
            </div>
          </div>
          <ArsipOtomatis />
        </>
      ) : <PustakaPage modul="dokumen" />}
    </>
  );
}
