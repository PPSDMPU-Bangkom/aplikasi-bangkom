import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext.jsx';
import { getStoredSession } from './api/client.js';
import { ErrorBanner } from './components/Feedback.jsx';
import LoginPage from './auth/LoginPage.jsx';
import AppLayout from './layout/AppLayout.jsx';
import BerandaPage from './features/beranda/BerandaPage.jsx';
import AnggotaPage from './features/anggota/AnggotaPage.jsx';
import SuratPage from './features/surat/SuratPage.jsx';
import SuratDetailPage from './features/surat/SuratDetailPage.jsx';
import TugasSayaPage from './features/tugas/TugasSayaPage.jsx';
import AbsensiPage from './features/absensi/AbsensiPage.jsx';
import NotifikasiPage from './features/notifikasi/NotifikasiPage.jsx';
import ProfilPage from './features/profil/ProfilPage.jsx';
import AgendaPage from './features/agenda/AgendaPage.jsx';
import AgendaDetailPage from './features/agenda/AgendaDetailPage.jsx';
import BankDokumenPage from './features/bankdokumen/BankDokumenPage.jsx';
import KegiatanPage from './features/kegiatan/KegiatanPage.jsx';
import KegiatanDetailPage from './features/kegiatan/KegiatanDetailPage.jsx';
import PustakaPage from './features/pustaka/PustakaPage.jsx';
import CariPage from './features/cari/CariPage.jsx';
import LogPage from './features/admin/LogPage.jsx';
import PengaturanPage from './features/admin/PengaturanPage.jsx';

function AdminRoute({ children }) {
  const { user } = useAuth();
  if (user?.role !== 'admin') {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default function App() {
  const { user, checking, authError, refreshUser } = useAuth();

  if (checking) {
    return (
      <main className="login-page">
        <div className="login-box" aria-busy="true">
          <div className="skeleton-line" style={{ width: '55%', height: '20px' }} />
          <div className="skeleton-line" style={{ width: '90%' }} />
          <div className="skeleton-line" style={{ width: '75%' }} />
        </div>
      </main>
    );
  }

  // Sesi masih tersimpan tapi server tidak bisa dihubungi: tawarkan coba lagi, bukan login ulang.
  if (!user && authError && getStoredSession()) {
    return (
      <main className="login-page">
        <div className="login-box">
          <ErrorBanner message={authError} onRetry={refreshUser} />
        </div>
      </main>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<BerandaPage />} />
        <Route path="/persuratan" element={<SuratPage />} />
        <Route path="/persuratan/:id" element={<SuratDetailPage />} />
        <Route path="/tugas" element={<TugasSayaPage />} />
        <Route path="/absensi" element={<AbsensiPage />} />
        <Route path="/notifikasi" element={<NotifikasiPage />} />
        <Route path="/agenda" element={<AgendaPage />} />
        <Route path="/agenda/:id" element={<AgendaDetailPage />} />
        <Route path="/kegiatan" element={<KegiatanPage />} />
        <Route path="/kegiatan/:id" element={<KegiatanDetailPage />} />
        <Route path="/dokumen" element={<BankDokumenPage />} />
        {['regulasi', 'kontak'].map((m) => (
          <Route key={m} path={`/${m}`} element={<PustakaPage key={m} modul={m} />} />
        ))}
        <Route path="/profil" element={<ProfilPage />} />
        <Route path="/cari" element={<CariPage />} />
        <Route path="/pengaturan" element={<AdminRoute><PengaturanPage /></AdminRoute>} />
        <Route path="/log" element={<AdminRoute><LogPage /></AdminRoute>} />
        <Route
          path="/anggota"
          element={
            <AdminRoute>
              <AnggotaPage />
            </AdminRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
