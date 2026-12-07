import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ErrorBanner, SkeletonTable } from '../../components/Feedback.jsx';

export default function BerandaPage() {
  const { user } = useAuth();
  const [anggota, setAnggota] = useState(() => dataTerakhir('anggota.list')?.items || []);
  const [loading, setLoading] = useState(() => !dataTerakhir('anggota.list'));
  const [error, setError] = useState('');

  const loadSummary = useCallback(async () => {
    setLoading(!dataTerakhir('anggota.list'));
    setError('');
    try {
      const data = await apiRequest('anggota.list');
      setAnggota(data.items || []);
    } catch (err) {
      setError(err.message || 'Gagal memuat ringkasan anggota.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const totalAktif = anggota.filter((a) => a.aktif).length;
  const totalAdmin = anggota.filter((a) => a.aktif && a.role === 'admin').length;
  const hariIni = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta'
  }).format(new Date());

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Selamat datang, {user?.nama}</h1>
          <p className="page-subtitle">{hariIni}</p>
        </div>
        {user?.role === 'admin' && (
          <Link to="/anggota" className="btn btn-secondary">
            <Users size={16} aria-hidden="true" />
            Kelola Anggota
          </Link>
        )}
      </div>

      <ErrorBanner message={error} onRetry={loadSummary} />

      {!error && (
      <section className="panel" aria-labelledby="daftar-tim-title">
        <div className="panel-header">
          <h2 id="daftar-tim-title" className="panel-title">
            Anggota Terdaftar
          </h2>
          {!loading && (
            <span className="form-hint">
              {totalAktif} aktif dari {anggota.length} akun, {totalAdmin} admin
            </span>
          )}
        </div>
        {loading ? (
          <SkeletonTable rows={4} cols={3} />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Email</th>
                <th>Peran</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {anggota.map((item) => (
                <tr key={item.id}>
                  <td className="cell-name">{item.nama}</td>
                  <td className="cell-email">{item.email}</td>
                  <td>{item.role === 'admin' ? 'Admin' : 'Anggota'}</td>
                  <td>
                    <span className={item.aktif ? 'badge badge-aktif' : 'badge badge-nonaktif'}>
                      {item.aktif ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      )}
    </>
  );
}
