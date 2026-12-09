import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Calendar,
  CheckSquare,
  Contact,
  CalendarDays,
  Files,
  FolderOpen,
  History,
  Home,
  LogOut,
  Mail,
  Menu,
  Moon,
  Settings,
  Sun,
  UserRound,
  Users
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import { apiRequest, dataTerakhir } from '../api/client.js';
import { getInitials } from '../lib/format.js';
import { antrean } from '../lib/antreanUnggah.js';
import StatusUnggah, { useAntrean } from '../components/StatusUnggah.jsx';
import { ConfirmDialog } from '../components/Feedback.jsx';
import KotakCari from '../features/cari/KotakCari.jsx';
import { pasangTema, temaSekarang } from '../lib/tema.js';

const LOGO = './ikon/logo-pusbang.png';

// Menu bawah di HP; sisanya ada di balik "Lainnya".
const MENU_HP = [
  ['/', 'Beranda', Home],
  ['/persuratan', 'Surat', Mail],
  ['/tugas', 'Tugas Saya', CheckSquare],
  ['/absensi', 'Absensi', Calendar]
];

const navClass = ({ isActive }) => (isActive ? 'nav-item active' : 'nav-item');

export default function AppLayout() {
  const { user, logout } = useAuth();
  const sisaUnggah = useAntrean().antre.length;
  const [tanyaKeluar, setTanyaKeluar] = useState(false);

  const { pathname, key: kunciLokasi } = useLocation();
  const [menuBuka, setMenuBuka] = useState(false); // hanya berpengaruh di HP
  // key berubah di tiap navigasi, termasuk saat memilih halaman yang sedang dibuka.
  useEffect(() => { setMenuBuka(false); }, [kunciLokasi]);
  const [notif, setNotif] = useState(() => dataTerakhir('notifikasi.list'));
  const [galatNotif, setGalatNotif] = useState('');
  const urutanNotif = useRef(0);

  const muatNotif = useCallback(async () => {
    const nomor = ++urutanNotif.current;
    try {
      const data = await apiRequest('notifikasi.list');
      if (nomor !== urutanNotif.current) return; // jawaban lama tidak boleh menimpa yang baru
      setNotif(data);
      setGalatNotif('');
    } catch (err) {
      if (nomor === urutanNotif.current) setGalatNotif(err.message || 'Gagal memuat notifikasi.');
    }
  }, []);

  // Diperiksa tiap pindah halaman dan tiap menit selama tab terlihat.
  useEffect(() => {
    muatNotif();
    const pengingat = setInterval(() => document.visibilityState === 'visible' && muatNotif(), 60000);
    return () => clearInterval(pengingat);
  }, [muatNotif, pathname]);

  const belum = notif?.belum_dibaca || 0;
  const angkaBelum = belum > 99 ? '99+' : belum;
  const [tema, setTema] = useState(temaSekarang);
  const gelap = tema === 'dark';

  function gantiTema() {
    const baru = gelap ? 'light' : 'dark';
    pasangTema(baru);
    setTema(baru);
  }

  function keluar() {
    antrean.kosongkan();
    logout();
  }

  return (
    <div className="app-shell">
      <aside id="menu-utama" className={menuBuka ? 'sidebar buka' : 'sidebar'} aria-label="Navigasi utama"
        onKeyDown={(e) => e.key === 'Escape' && setMenuBuka(false)}>
        <div className="sidebar-brand">
          <img src={LOGO} alt="" className="logo-pusbang" width="40" height="40" />
          <div>
            <p className="sidebar-brand-title">Bangkom</p>
            <p className="sidebar-brand-sub">Pusbang Udara</p>
          </div>
        </div>

        <nav className="sidebar-nav">
          <KotakCari key={pathname} />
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

          <NavLink to="/agenda" className={navClass}>
            <CalendarDays size={16} aria-hidden="true" />
            <span>Agenda &amp; Notulen</span>
          </NavLink>

          <NavLink to="/dokumen-kegiatan" className={navClass}>
            <Files size={16} aria-hidden="true" />
            <span>Dokumen Kegiatan</span>
          </NavLink>

          <NavLink to="/dokumen" className={navClass}>
            <FolderOpen size={16} aria-hidden="true" />
            <span>Bank Dokumen</span>
          </NavLink>

          <NavLink to="/regulasi" className={navClass}>
            <BookOpen size={16} aria-hidden="true" />
            <span>Pustaka Regulasi</span>
          </NavLink>

          <NavLink to="/kontak" className={navClass}>
            <Contact size={16} aria-hidden="true" />
            <span>Buku Kontak</span>
          </NavLink>

          <NavLink to="/profil" className={navClass}>
            <UserRound size={16} aria-hidden="true" />
            <span>Profil</span>
          </NavLink>

          {user?.role === 'admin' && (
            <>
              <div className="sidebar-section-label">Admin</div>
              <NavLink to="/anggota" className={navClass}>
                <Users size={16} aria-hidden="true" />
                <span>Kelola Anggota</span>
              </NavLink>
              <NavLink to="/pengaturan" className={navClass}>
                <Settings size={16} aria-hidden="true" />
                <span>Pengaturan</span>
              </NavLink>
              <NavLink to="/log" className={navClass}>
                <History size={16} aria-hidden="true" />
                <span>Log Aktivitas</span>
              </NavLink>
            </>
          )}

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
        {/* Bar atas: logo (di HP, karena sidebar tersembunyi), tombol tema, dan lonceng notifikasi */}
        <header className="bar-atas">
          <NavLink to="/" className="bar-logo" aria-label="Beranda">
            <img src={LOGO} alt="" width="32" height="32" />
            <span>Bangkom</span>
          </NavLink>
          <div className="bar-aksi">
            <button type="button" className="tombol-ikon" onClick={gantiTema}
              aria-label={gelap ? 'Pakai tema terang' : 'Pakai tema gelap'} title={gelap ? 'Tema terang' : 'Tema gelap'}>
              {gelap ? <Sun key="terang" size={19} aria-hidden="true" /> : <Moon key="gelap" size={19} aria-hidden="true" />}
            </button>
            <NavLink to="/notifikasi" className={({ isActive }) => (isActive ? 'tombol-ikon aktif' : 'tombol-ikon')}
              aria-label={belum ? `Notifikasi, ${belum} belum dibaca` : 'Notifikasi'} title="Notifikasi">
              <Bell size={19} aria-hidden="true" />
              {belum > 0 && <span className="lonceng-angka" aria-hidden="true">{angkaBelum}</span>}
            </NavLink>
          </div>
        </header>
        <main className="content-container">
          <Outlet context={{ notif, galatNotif, muatNotif }} />
        </main>
      </div>

      <nav className="menu-hp" aria-label="Menu bawah">
        {MENU_HP.map(([ke, label, Ikon]) => (
          <NavLink key={ke} to={ke} end={ke === '/'} onClick={() => setMenuBuka(false)}
            className={({ isActive }) => (isActive && !menuBuka ? 'aktif' : undefined)}>
            <Ikon size={20} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
        <button type="button" className={menuBuka ? 'aktif' : undefined} aria-expanded={menuBuka} aria-controls="menu-utama"
          onClick={() => setMenuBuka((b) => !b)}>
          <Menu size={20} aria-hidden="true" />
          <span>Lainnya</span>
        </button>
      </nav>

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
