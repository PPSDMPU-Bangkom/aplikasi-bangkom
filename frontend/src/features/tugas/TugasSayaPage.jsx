import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, CheckSquare, RotateCcw } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import {
  EmptyState,
  ErrorBanner,
  SkeletonTable,
  StatusNotice
} from '../../components/Feedback.jsx';
import { formatTanggal, formatTanggalJam } from '../../lib/format.js';
import AgendaSaya from './AgendaSaya.jsx';
import {
  JENIS_LABEL_MAP,
  getDisposisiStatusInfo
} from '../surat/suratConstants.js';

const GROUPS = [
  {
    key: 'terlambat',
    title: 'Terlambat',
    headerClass: 'tugas-group-header tugas-group-danger',
    emptyHint: ''
  },
  {
    key: 'mendekati',
    title: 'Mendekati Deadline (≤ 3 hari)',
    headerClass: 'tugas-group-header tugas-group-warning',
    emptyHint: ''
  },
  {
    key: 'aktif',
    title: 'Aktif',
    headerClass: 'tugas-group-header',
    emptyHint: ''
  },
  {
    key: 'selesai',
    title: 'Selesai',
    headerClass: 'tugas-group-header',
    emptyHint: ''
  }
];

export default function TugasSayaPage() {
  const [items, setItems] = useState(() => dataTerakhir('tugas.list')?.items || []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState('');

  const urutan = useRef(0);

  const loadTugas = useCallback(async () => {
    const nomor = ++urutan.current;
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('tugas.list');
      if (nomor !== urutan.current) return;
      setItems(data.items || []);
    } catch (err) {
      setError(err.message || 'Gagal memuat daftar tugas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTugas();
  }, [loadTugas]);

  const grouped = useMemo(() => {
    const map = { terlambat: [], mendekati: [], aktif: [], selesai: [] };
    for (const item of items) {
      if (item.kelompok in map) {
        map[item.kelompok].push(item);
      } else {
        map.aktif.push(item);
      }
    }
    return map;
  }, [items]);

  // Kerangka hanya saat belum ada data; setelah mengubah status, daftar lama tetap tampil.
  const memuatAwal = loading && items.length === 0;

  const totalBelumSelesai =
    grouped.terlambat.length + grouped.mendekati.length + grouped.aktif.length;

  async function handleStatusChange(item, nextStatus) {
    setBusyId(item.id);
    setError('');
    // Kartu langsung pindah; server menyusul di belakang.
    urutan.current += 1;
    setItems((lama) =>
      lama.map((x) => {
        if (x.id !== item.id) return x;
        const kelompok =
          nextStatus === 'selesai' ? 'selesai' : x.kelompok === 'selesai' ? 'aktif' : x.kelompok;
        return { ...x, status: nextStatus, kelompok };
      })
    );
    try {
      await apiRequest('disposisi.updateStatus', {
        id: item.id,
        status: nextStatus
      });
      const label = getDisposisiStatusInfo(nextStatus).label;
      setNotice({
        type: 'success',
        message: `Tugas "${item.surat_perihal}" diperbarui menjadi ${label}.`
      });
      loadTugas();
    } catch (err) {
      await loadTugas();
      setError(err.message || 'Gagal memperbarui status tugas.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Tugas Saya</h1>
          <p className="page-subtitle">
            {memuatAwal
              ? 'Memuat disposisi yang ditujukan kepada Anda...'
              : `${totalBelumSelesai} tugas belum selesai, ${grouped.selesai.length} selesai.`}
          </p>
        </div>
        <Link to="/persuratan" className="btn btn-secondary">
          Buka Persuratan
        </Link>
      </div>

      <div className="notice-stack">
        <ErrorBanner message={error} onRetry={loadTugas} />
        {notice && (
          <StatusNotice
            type={notice.type}
            message={notice.message}
            onClose={() => setNotice(null)}
          />
        )}
      </div>

      <AgendaSaya />

      {memuatAwal ? (
        <section className="panel">
          <SkeletonTable rows={5} cols={5} />
        </section>
      ) : items.length === 0 ? (
        <section className="panel">
          <EmptyState
            icon={CheckSquare}
            title="Belum ada tugas disposisi"
            description="Disposisi dokumen yang ditujukan kepada Anda akan muncul di halaman ini."
            action={
              <Link to="/persuratan" className="btn btn-primary">
                Lihat Persuratan
              </Link>
            }
          />
        </section>
      ) : (
        GROUPS.map((group) => {
          const rows = grouped[group.key];
          if (rows.length === 0) {
            return null;
          }

          return (
            <section key={group.key} className="panel" aria-labelledby={`tugas-${group.key}`}>
              <div className={group.headerClass}>
                <h2 id={`tugas-${group.key}`} className="tugas-group-title">
                  {group.title}
                </h2>
                <span className="form-hint">{rows.length} tugas</span>
              </div>

              <table className="data-table">
                <thead>
                  <tr>
                    <th>Dokumen</th>
                    <th>Instruksi</th>
                    <th>Deadline</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((item) => {
                    const st = getDisposisiStatusInfo(item.status);
                    const isBusy = busyId === item.id;

                    return (
                      <tr key={item.id}>
                        <td>
                          <Link to={`/persuratan/${item.surat_id}`} className="table-link">
                            {item.surat_perihal}
                          </Link>
                          <span className="cell-sub">
                            {JENIS_LABEL_MAP[item.surat_jenis] || item.surat_jenis} &middot; {item.surat_nomor}
                            {item.surat_asal_tujuan ? ` · ${item.surat_asal_tujuan}` : ''}
                          </span>
                        </td>
                        <td>
                          <span>{item.instruksi}</span>
                          {item.catatan && (
                            <span className="cell-sub">{item.catatan}</span>
                          )}
                          <span className="cell-sub">Dari: {item.created_by_nama}</span>
                        </td>
                        <td>
                          <div className="deadline-cell">
                            <span>{item.deadline ? formatTanggal(item.deadline) : '-'}</span>
                            {item.kelompok === 'terlambat' && (
                              <span className="badge badge-terlambat">Terlambat</span>
                            )}
                            {item.kelompok === 'mendekati' && (
                              <span className="badge badge-mendekati">Segera</span>
                            )}
                          </div>
                        </td>
                        <td className="cell-nowrap">
                          <span className={st.badgeClass}>{st.label}</span>
                          {item.status === 'selesai' && item.selesai_at && (
                            <span className="cell-sub">{formatTanggalJam(item.selesai_at)}</span>
                          )}
                        </td>
                        <td>
                          <div className="table-actions">
                            {item.status === 'belum_dikerjakan' && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={isBusy}
                                onClick={() => handleStatusChange(item, 'proses')}
                              >
                                Proses
                              </button>
                            )}
                            {item.status !== 'selesai' && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={isBusy}
                                onClick={() => handleStatusChange(item, 'selesai')}
                              >
                                <CheckCircle2 size={14} aria-hidden="true" />
                                Selesai
                              </button>
                            )}
                            {item.status === 'selesai' && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={isBusy}
                                onClick={() => handleStatusChange(item, 'proses')}
                              >
                                <RotateCcw size={14} aria-hidden="true" />
                                Buka Kembali
                              </button>
                            )}
                            <Link
                              to={`/persuratan/${item.surat_id}`}
                              className="btn btn-ghost btn-sm"
                            >
                              Detail
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          );
        })
      )}
    </>
  );
}
