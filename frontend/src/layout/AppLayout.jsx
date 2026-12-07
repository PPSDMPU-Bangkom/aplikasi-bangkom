import React from 'react';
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
            onClick={logout}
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
    </div>
  );
}
