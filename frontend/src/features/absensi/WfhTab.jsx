import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, FileDown, Minus, Pencil, UserRound } from 'lucide-react';
import { apiRequest } from '../../api/client.js';
import { EmptyState, ErrorBanner } from '../../components/Feedback.jsx';
import { formatTanggal, unduhBase64 } from '../../lib/format.js';
import { buildMonthDays, formatBulanLabel, statusBawaan } from './absensiConstants.js';
import LaporanWfhModal from './LaporanWfhModal.jsx';
import ProfilWfhModal from './ProfilWfhModal.jsx';

/**
 * Laporan harian kinerja WFH. Hari WFH = tanggal bercatatan WFH, atau Jumat tanpa catatan (aturan bawaan).
 * Satu laporan per tanggal; PDF dibuat Apps Script (satu halaman per tanggal).
 */
export default function WfhTab({
  bulan, hariIni, anggota = [], items = [], hariLibur = [], currentUser, maxUploadMb, onPreviewFile, onSaved
}) {
  const isAdmin = currentUser?.role === 'admin';
  const [targetUserId, setTargetUserId] = useState('');
  const activeUserId = isAdmin ? (targetUserId || currentUser?.id) : currentUser?.id;
  const member = useMemo(
    () => anggota.find((u) => u.id === activeUserId) || { id: activeUserId, nama: currentUser?.nama || '' },
    [anggota, activeUserId, currentUser?.nama]
  );

  const [dataDiri, setDataDiri] = useState(null);
  const [error, setError] = useState('');
  const [profilBuka, setProfilBuka] = useState(false);
  const [target, setTarget] = useState(null);
  const [unduh, setUnduh] = useState('');

  const muatDataDiri = useCallback(async () => {
    setDataDiri(null);
    try {
      setDataDiri(await apiRequest('wfh.data', { user_id: activeUserId }));
    } catch (err) {
      setError(err.message || 'Gagal memuat data diri laporan.');
    }
  }, [activeUserId]);
  useEffect(() => { muatDataDiri(); }, [muatDataDiri]);

  const catatan = useMemo(() => {
    const peta = {};
    for (const item of items) if (item.user_id === activeUserId) peta[item.tanggal] = item;
    return peta;
  }, [items, activeUserId]);

  const baris = useMemo(
    () => buildMonthDays(bulan, hariLibur).filter((d) => d.isWorkingDay
      && (catatan[d.ymd] ? catatan[d.ymd].status === 'WFH' : statusBawaan(d.ymd, hariLibur) === 'WFH')),
    [bulan, hariLibur, catatan]
  );
  const terisi = baris.filter((d) => catatan[d.ymd]?.laporan?.uraian).length;
  const profilLengkap = Boolean(dataDiri && dataDiri.profil.nip && dataDiri.profil.jabatan);

  async function unduhPdf(params, kunci) {
    setUnduh(kunci);
    setError('');
    try {
      const hasil = await apiRequest('wfh.pdf', { user_id: activeUserId, ...params });
      unduhBase64(hasil.nama, hasil.content_base64);
    } catch (err) {
      setError(err.message || 'Gagal membuat PDF.');
    } finally {
      setUnduh('');
    }
  }

  return (
    <div className="abs-stack">
      <ErrorBanner message={error} />

      <section className="panel" aria-labelledby="wfh-diri-title">
        <div className="panel-header">
          <h2 id="wfh-diri-title" className="panel-title">Data Diri Laporan</h2>
          <div className="page-actions">
            {isAdmin && (
              <select className="form-select" aria-label="Anggota" value={activeUserId}
                onChange={(e) => setTargetUserId(e.target.value)}>
                {anggota.map((u) => (
                  <option key={u.id} value={u.id}>{u.nama}{u.id === currentUser?.id ? ' (Saya)' : ''}</option>
                ))}
              </select>
            )}
            <button type="button" className="btn btn-secondary btn-sm" disabled={!dataDiri}
              onClick={() => setProfilBuka(true)}>
              <UserRound size={14} aria-hidden="true" />
              Ubah Data Diri
            </button>
          </div>
        </div>
        <div className="panel-body">
          {!dataDiri ? (
            <p className="form-hint">Memuat...</p>
          ) : profilLengkap ? (
            <p className="form-hint" style={{ margin: 0 }}>
              {member.nama} · NIP {dataDiri.profil.nip} · {dataDiri.profil.status}
              {dataDiri.profil.pangkat_gol ? ` · ${dataDiri.profil.pangkat_gol}` : ''} · {dataDiri.profil.jabatan}
            </p>
          ) : (
            <div className="alert alert-warning" role="status">
              <div className="alert-content">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>NIP dan jabatan belum diisi. Lengkapi dulu lewat <strong>Ubah Data Diri</strong> agar PDF laporan bisa dibuat.</span>
              </div>
            </div>
          )}
          {dataDiri && isAdmin && !dataDiri.penandatangan.koordinator.nama && (
            <p className="form-hint" style={{ margin: '8px 0 0' }}>
              Penandatangan laporan belum diatur. Isi di tab Pengaturan Absensi.
            </p>
          )}
        </div>
      </section>

      <section className="panel" aria-labelledby="wfh-daftar-title">
        <div className="panel-header">
          <div>
            <h2 id="wfh-daftar-title" className="panel-title">Hari WFH — {formatBulanLabel(bulan)}</h2>
            <span className="form-hint">{terisi} dari {baris.length} laporan terisi</span>
          </div>
          <button type="button" className="btn btn-primary btn-sm" disabled={terisi === 0 || Boolean(unduh)}
            onClick={() => unduhPdf({ bulan }, 'bulan')}>
            <FileDown size={14} aria-hidden="true" />
            {unduh === 'bulan' ? 'Membuat PDF...' : 'Unduh PDF Bulan Ini'}
          </button>
        </div>

        {baris.length === 0 ? (
          <EmptyState title="Tidak ada hari WFH bulan ini"
            description="Hari WFH adalah Jumat, atau tanggal yang dicatat WFH di tab Rencana Saya." />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Uraian Kegiatan</th>
                <th>Foto Absensi</th>
                <th style={{ textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {baris.map((day) => {
                const rec = catatan[day.ymd] || null;
                const lap = rec?.laporan?.uraian ? rec.laporan : null;
                return (
                  <tr key={day.ymd} className={day.ymd === hariIni ? 'abs-row-today' : ''}>
                    <td className="cell-nowrap"><strong>{day.hariSingkat}, {formatTanggal(day.ymd)}</strong></td>
                    <td>
                      {lap ? lap.uraian : <span className="badge badge-belum">Belum diisi</span>}
                    </td>
                    <td className="cell-nowrap">
                      {lap ? ['pagi', 'sore'].map((slot) => (
                        <span key={slot} className="form-hint" style={{ marginRight: '12px' }}>
                          {lap[slot] ? <Check size={13} aria-hidden="true" /> : <Minus size={13} aria-hidden="true" />}{' '}
                          {slot === 'pagi' ? 'Pagi' : 'Sore'}
                          <span className="sr-only">{lap[slot] ? ' sudah ada' : ' belum ada'}</span>
                        </span>
                      )) : <span className="form-hint">-</span>}
                    </td>
                    <td>
                      <div className="table-actions">
                        {lap && (
                          <button type="button" className="btn btn-ghost btn-sm" disabled={Boolean(unduh)}
                            onClick={() => unduhPdf({ tanggal: day.ymd }, day.ymd)}>
                            <FileDown size={13} aria-hidden="true" />
                            {unduh === day.ymd ? 'Membuat...' : 'PDF'}
                          </button>
                        )}
                        <button type="button" className="btn btn-secondary btn-sm"
                          onClick={() => setTarget({ day, record: rec })}>
                          <Pencil size={13} aria-hidden="true" />
                          {lap ? 'Ubah' : 'Isi Laporan'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {profilBuka && dataDiri && (
        <ProfilWfhModal member={member} profil={dataDiri.profil}
          onSaved={(profil) => setDataDiri((lama) => ({ ...lama, profil }))}
          onClose={() => setProfilBuka(false)} />
      )}
      {target && (
        <LaporanWfhModal key={target.day.ymd} member={member} day={target.day} record={target.record}
          maxUploadMb={maxUploadMb} onPreviewFile={onPreviewFile} onSaved={onSaved}
          onClose={() => setTarget(null)} />
      )}
    </div>
  );
}
