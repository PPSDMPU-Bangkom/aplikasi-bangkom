import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  Contact,
  FileText,
  FolderOpen,
  Home,
  LogOut,
  Mail,
  Users
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import { getInitials } from '../lib/format.js';
import { antrean } from '../lib/antreanUnggah.js';
import StatusUnggah, { useAntrean } from '../components/StatusUnggah.jsx';
import { ConfirmDialog } from '../components/Feedback.jsx';

// Menu yang belum dibuat: ditampilkan redup supaya anggota tahu apa yang akan datang.
const UPCOMING_MENUS = [
  { label: 'Agenda & Notulen', icon: FileText },
  { label: 'Bank Dokumen', icon: FolderOpen },
  { label: 'Pustaka Regulasi', icon: BookOpen },
  { label: 'Buku Kontak', icon: Contact }
];

const navClass = ({ isActive }) => (isActive ? 'nav-item active' : 'nav-item');

export default function AppLayout() {
  const { user, logout } = useAuth();
  const sisaUnggah = useAntrean().antre.length;
  const [tanyaKeluar, setTanyaKeluar] = useState(false);

  function keluar() {
    antrean.kosongkan();
    logout();
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Navigasi utama">
        <div className="sidebar-brand">
          <p className="sidebar-brand-title">Aplikasi Bangkom</p>
          <p className="sidebar-brand-sub">Portal Kerja Unit</p>
        </div>

        <nav className="sidebar-nav">
          <NavLink to="/" end className={navClass}>
            <Home size={16} aria-hidden="true" />
            <span>Beranda</span>
          </NavLink>

          <NavLink to="/persuratan" className={navClass}>
            <Mail size={16} aria-hidden="true" />
            <span>Persuratan</span>
          </NavLink>

          <NavLink to="/tugas" className={navClass}>
            <CheckSquare size={16} aria-hidden="true" />
            <span>Tugas Saya</span>
          </NavLink>

          <NavLink to="/absensi" className={navClass}>
            <Calendar size={16} aria-hidden="true" />
            <span>Absensi</span>
          </NavLink>

          {user?.role === 'admin' && (
            <NavLink to="/anggota" className={navClass}>
              <Users size={16} aria-hidden="true" />
              <span>Kelola Anggota</span>
            </NavLink>
          )}

          <div className="sidebar-section-label">Segera hadir</div>
          {UPCOMING_MENUS.map(({ label, icon: Icon }) => (
            <div key={label} className="nav-item disabled" aria-disabled="true">
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
            </div>
          ))}
        </nav>

        <div className="sidebar-user">
          {user?.foto_url ? (
            <img
              src={user.foto_url}
              alt=""
              className="user-avatar"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className="user-avatar" aria-hidden="true">
              {getInitials(user?.nama)}
            </span>
          )}
          <div className="user-meta">
            <span className="user-name" title={user?.nama}>{user?.nama}</span>
            <span className="user-role">{user?.role === 'admin' ? 'Admin' : 'Anggota'}</span>
          </div>
          <button
            type="button"
            className="sidebar-logout"
            onClick={() => (sisaUnggah ? setTanyaKeluar(true) : keluar())}
            aria-label="Keluar"
            title="Keluar"
          >
            <LogOut size={16} aria-hidden="true" />
          </button>
        </div>
      </aside>

      <div className="main-area">
        <main className="content-container">
          <Outlet />
        </main>
      </div>

      <StatusUnggah />
      <ConfirmDialog
        open={tanyaKeluar}
        title="Masih mengunggah file"
        message={
          sisaUnggah
            ? `${sisaUnggah} file belum selesai diunggah. Jika keluar sekarang, file yang belum terkirim dibatalkan dan perlu diunggah ulang.`
            : 'Semua file sudah selesai diproses. Keluar dari aplikasi?'
        }
        confirmLabel="Tetap keluar"
        onConfirm={keluar}
        onCancel={() => setTanyaKeluar(false)}
      />
    </div>
  );
}
