import React from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { apiRequest } from '../../api/client.js';
import { EmptyState, ErrorBanner, SkeletonTable } from '../../components/Feedback.jsx';
import { formatTanggalJam } from '../../lib/format.js';

export default function NotifikasiPage() {
  // Data dipegang AppLayout, supaya angka di menu dan daftar ini selalu sama.
  const { notif, galatNotif, muatNotif } = useOutletContext();
  const items = notif?.items || [];
  const belum = notif?.belum_dibaca || 0;

  // Gagal menandai tidak perlu menahan pengguna: notifikasinya tetap "baru" dan bisa diklik lagi.
  async function tandai(action, payload) {
    try {
      await apiRequest(action, payload);
    } finally {
      muatNotif();
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Notifikasi</h1>
          <p className="page-subtitle">
            {!notif ? 'Memuat notifikasi...' : belum ? `${belum} belum dibaca.` : 'Semua sudah dibaca.'}
          </p>
        </div>
        {belum > 0 && (
          <button type="button" className="btn btn-secondary" onClick={() => tandai('notifikasi.bacaSemua')}>
            Tandai semua dibaca
          </button>
        )}
      </div>

      <div className="notice-stack">
        <ErrorBanner message={galatNotif} onRetry={muatNotif} />
      </div>

      {!notif ? (
        !galatNotif && (
          <section className="panel">
            <SkeletonTable rows={4} cols={2} />
          </section>
        )
      ) : items.length === 0 ? (
        <section className="panel">
          <EmptyState
            icon={Bell}
            title="Belum ada notifikasi"
            description="Disposisi untuk Anda, serta komentar dan laporan baru pada dokumen terkait, akan muncul di sini."
          />
        </section>
      ) : (
        <section className="panel">
          <ul className="notif-list">
            {items.map((n) => (
              <li key={n.id}>
                <Link
                  to={n.tautan}
                  className={n.dibaca ? 'notif-row' : 'notif-row notif-baru'}
                  onClick={() => !n.dibaca && tandai('notifikasi.baca', { id: n.id })}
                >
                  <span className="notif-judul">{n.judul}</span>
                  <span className="notif-pesan">{n.pesan}</span>
                  <span className="notif-meta">
                    {!n.dibaca && <span className="badge badge-didisposisi">Baru</span>}
                    {formatTanggalJam(n.created_at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
