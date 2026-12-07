import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ErrorBanner, SkeletonTable } from '../../components/Feedback.jsx';
import { getInitials, todayWibYmd } from '../../lib/format.js';

// Kunci sama dengan yang diperiksa database sebelum mengirim email.
const JENIS_EMAIL = [
  ['disposisi_baru', 'Disposisi baru', 'Saat Anda ditunjuk menindaklanjuti surat.'],
  ['pengingat_deadline', 'Pengingat tenggat', '3 hari dan 1 hari sebelum tenggat, lalu saat terlambat.'],
  ['komentar_baru', 'Komentar dan laporan', 'Saat ada komentar atau laporan baru di surat yang Anda pegang.'],
  ['pengingat_agenda', 'Pengingat agenda', 'Sehari sebelum kegiatan yang Anda ikuti.']
];

function PreferensiEmail() {
  const { user, perbaruiUser } = useAuth();
  const [menyimpan, setMenyimpan] = useState(null); // { kunci: nilai } yang sedang dikirim
  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const pref = { ...user.pref_email, ...menyimpan };

  // Langsung tersimpan saat dicentang; kalau gagal, centang kembali ke nilai di server.
  async function ubah(kunci, nilai) {
    setMenyimpan({ [kunci]: nilai });
    setPesan('');
    setGalat('');
    try {
      const data = await apiRequest('profil.updatePrefEmail', { pref_email: { [kunci]: nilai } });
      perbaruiUser(data.user);
      setPesan('Tersimpan.');
    } catch (err) {
      setGalat(err.message || 'Gagal menyimpan pengaturan.');
    } finally {
      setMenyimpan(null);
    }
  }

  return (
    <section className="panel" aria-labelledby="pref-title">
      <div className="panel-header">
        <h2 id="pref-title" className="panel-title">Email pemberitahuan</h2>
        <span className="form-hint" role="status">{menyimpan ? 'Menyimpan…' : pesan}</span>
      </div>
      <div className="panel-body">
        <p className="form-hint">Dikirim ke {user.email}. Pemberitahuan di dalam aplikasi tetap muncul.</p>
        <ErrorBanner message={galat} />
        <div className="pref-list">
          {JENIS_EMAIL.map(([kunci, judul, keterangan]) => (
            <label key={kunci} className="pref-item">
              <input
                type="checkbox"
                checked={pref[kunci] !== false}
                disabled={Boolean(menyimpan)}
                onChange={(e) => ubah(kunci, e.target.checked)}
              />
              <span>
                <strong>{judul}</strong>
                <span className="form-hint">{keterangan}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}

function SaldoSaya() {
  const { user } = useAuth();
  const tahun = Number(todayWibYmd().slice(0, 4));
  const [data, setData] = useState(() => dataTerakhir('saldocuti.list', { tahun }));
  const [galat, setGalat] = useState('');

  const muat = useCallback(async () => {
    setGalat('');
    try {
      setData(await apiRequest('saldocuti.list', { tahun }));
    } catch (err) {
      setGalat(err.message || 'Gagal memuat saldo cuti.');
    }
  }, [tahun]);

  useEffect(() => {
    muat();
  }, [muat]);

  // Admin menerima saldo semua anggota; ambil punya sendiri.
  const saldo = data?.items.find((s) => s.user_id === user.id);

  return (
    <section className="panel" aria-labelledby="saldo-title">
      <div className="panel-header">
        <h2 id="saldo-title" className="panel-title">Saldo cuti saya {tahun}</h2>
      </div>
      <ErrorBanner message={galat} onRetry={muat} />
      {!data ? (
        !galat && <SkeletonTable rows={1} cols={3} />
      ) : !saldo ? (
        <p className="panel-body form-hint">Saldo cuti Anda belum tersedia.</p>
      ) : (
        <>
          <dl className="saldo-ringkas">
            <div><dt>Hak cuti</dt><dd>{saldo.total_hak} hari</dd></div>
            <div><dt>Terpakai</dt><dd>{saldo.terpakai} hari</dd></div>
            <div><dt>Sisa</dt><dd className={saldo.sisa < 0 ? 'saldo-minus' : undefined}>{saldo.sisa} hari</dd></div>
          </dl>
          {saldo.belum_diatur && <p className="panel-body form-hint">Saldo tahun ini belum diatur admin.</p>}
        </>
      )}
    </section>
  );
}

export default function ProfilPage() {
  const { user } = useAuth();

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Profil</h1>
          <p className="page-subtitle">Nama dan foto mengikuti data anggota dan akun Google Anda.</p>
        </div>
      </div>

      <div className="panel profil-identitas">
        {user.foto_url ? (
          <img src={user.foto_url} alt="" className="profil-foto" referrerPolicy="no-referrer" />
        ) : (
          <span className="profil-foto" aria-hidden="true">{getInitials(user.nama)}</span>
        )}
        <div>
          <p className="profil-nama">{user.nama}</p>
          <p className="form-hint">{user.email}</p>
          <p className="form-hint">{user.role === 'admin' ? 'Admin' : 'Anggota'}</p>
        </div>
      </div>

      <PreferensiEmail />
      <SaldoSaya />
    </>
  );
}
