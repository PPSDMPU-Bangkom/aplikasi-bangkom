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
        <Route path="/profil" element={<ProfilPage />} />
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
