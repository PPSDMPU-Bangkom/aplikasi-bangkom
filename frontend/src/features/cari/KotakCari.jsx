import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';

// Satu kotak untuk mencari di semua modul; dipakai di sidebar dan halaman Pencarian.
export default function KotakCari({ awal = '', autoFocus = false }) {
  const [q, setQ] = useState(awal);
  const navigate = useNavigate();

  function kirim(e) {
    e.preventDefault();
    if (q.trim().length >= 2) navigate(`/cari?q=${encodeURIComponent(q.trim())}`);
  }

  return (
    <form role="search" className="kotak-cari" onSubmit={kirim}>
      <Search size={15} aria-hidden="true" />
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} autoFocus={autoFocus}
        placeholder="Cari di semua data..." aria-label="Cari di semua data" />
    </form>
  );
}
