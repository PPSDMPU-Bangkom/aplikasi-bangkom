import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  Pencil,
  Trash2,
  Upload
} from 'lucide-react';
import { apiRequest } from '../../api/client.js';
import { ErrorBanner } from '../../components/Feedback.jsx';
import FileButton from '../../components/FileButton.jsx';
import {
  formatTanggal,
  formatUkuranFile,
  getDriveViewUrl,
  readFileAsBase64,
  validateClientFile
} from '../../lib/format.js';
import {
  ABSENSI_STATUS_LIST,
  HARI_MINGGU_OPTIONS,
  JENIS_CUTI_OPTIONS,
  STATUS_BOLEH_LIBUR,
  buildMonthDays,
  formatBulanLabel,
  gabungItems,
  getStatusInfo
} from './absensiConstants.js';

function countEstimatedDates(mulai, selesai, hariMinggu, status, termasukLibur, liburMap) {
  if (!mulai || !/^\d{4}-\d{2}-\d{2}$/.test(mulai)) {
    return { total: 0, skipped: 0 };
  }
  const end = selesai && /^\d{4}-\d{2}-\d{2}$/.test(selesai) ? selesai : mulai;
  if (end < mulai) {
    return { total: 0, skipped: 0 };
  }

  const allowHoliday = Boolean(termasukLibur) && STATUS_BOLEH_LIBUR.includes(status);
  const hariSet = hariMinggu.length > 0 ? new Set(hariMinggu) : null;

  let cur = new Date(`${mulai}T00:00:00Z`);
  const endDate = new Date(`${end}T00:00:00Z`);
  let total = 0;
  let skipped = 0;
  let guard = 0;

  while (cur <= endDate && guard < 367) {
    guard += 1;
    const ymd = cur.toISOString().slice(0, 10);
    const dow = cur.getUTCDay();
    const matchDow = !hariSet || hariSet.has(dow);
    const nonWorking = dow === 0 || dow === 6 || Boolean(liburMap[ymd]);

    if (matchDow) {
      if (!nonWorking || allowHoliday) {
        total += 1;
      } else {
        skipped += 1;
      }
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  return { total, skipped };
}

export default function RencanaSayaTab({
  bulan,
  tahun,
  hariIni,
  anggota = [],
  items = [],
  hariLibur = [],
  allHariLibur = [],
  saldoSaya,
  saldoTim = [],
  pengaturan,
  currentUser,
  onSelectCell,
  onPreviewFile,
  onSaved
}) {
  const isAdmin = currentUser?.role === 'admin';
  const maxUploadMb = pengaturan?.max_upload_mb || 20;

  const [targetUserId, setTargetUserId] = useState(currentUser?.id || '');
  const [mode, setMode] = useState('satu'); // 'satu' | 'rentang'
  const [tanggalMulai, setTanggalMulai] = useState(hariIni || `${bulan}-01`);
  const [tanggalSelesai, setTanggalSelesai] = useState(hariIni || `${bulan}-01`);
  const [hariMinggu, setHariMinggu] = useState([]);
  const [status, setStatus] = useState('WFO');
  const [jenisCuti, setJenisCuti] = useState('Tahunan');
  const [termasukLibur, setTermasukLibur] = useState(false);
  const [keterangan, setKeterangan] = useState('');
  const [pickedFile, setPickedFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!targetUserId && currentUser?.id) {
      setTargetUserId(currentUser.id);
    }
  }, [currentUser?.id, targetUserId]);

  const activeUserId = isAdmin ? (targetUserId || currentUser?.id) : currentUser?.id;
  const activeMember = useMemo(
    () => anggota.find((u) => u.id === activeUserId) || { id: activeUserId, nama: currentUser?.nama || '' },
    [anggota, activeUserId, currentUser?.nama]
  );

  const activeSaldo = useMemo(() => {
    if (!isAdmin || activeUserId === currentUser?.id) {
      return saldoSaya;
    }
    return saldoTim.find((s) => s.user_id === activeUserId) || null;
  }, [isAdmin, activeUserId, currentUser?.id, saldoSaya, saldoTim]);

  const liburMap = useMemo(() => {
    const map = {};
    const source = allHariLibur.length > 0 ? allHariLibur : hariLibur;
    for (const hl of source) {
      map[hl.tanggal] = hl;
    }
    return map;
  }, [allHariLibur, hariLibur]);

  const bolehLibur = STATUS_BOLEH_LIBUR.includes(status);

  const estimasi = useMemo(
    () =>
      countEstimatedDates(
        tanggalMulai,
        mode === 'rentang' ? tanggalSelesai : tanggalMulai,
        mode === 'rentang' ? hariMinggu : [],
        status,
        termasukLibur,
        liburMap
      ),
    [tanggalMulai, tanggalSelesai, mode, hariMinggu, status, termasukLibur, liburMap]
  );

  // Peringatan dini jika Cuti Tahunan diperkirakan membuat saldo kurang (tetap boleh disimpan).
  const saldoWarning = useMemo(() => {
    if (status !== 'Cuti' || jenisCuti !== 'Tahunan' || !activeSaldo) {
      return '';
    }
    if (String(tanggalMulai).slice(0, 4) !== String(activeSaldo.tahun)) {
      return '';
    }
    if (activeSaldo.sisa - estimasi.total < 0) {
      return `Perhatian: Sisa saldo Cuti Tahunan ${activeSaldo.tahun} saat ini ${activeSaldo.sisa} hari, sedangkan pengisian ini mencakup ${estimasi.total} hari kerja. Data tetap boleh disimpan.`;
    }
    return '';
  }, [status, jenisCuti, activeSaldo, tanggalMulai, estimasi.total]);

  const monthDays = useMemo(() => buildMonthDays(bulan, hariLibur), [bulan, hariLibur]);
  const myRecordByDate = useMemo(() => {
    const map = {};
    for (const item of items) {
      if (item.user_id === activeUserId) {
        map[item.tanggal] = item;
      }
    }
    return map;
  }, [items, activeUserId]);

  const listRows = useMemo(
    () => monthDays.filter((d) => d.isWorkingDay || Boolean(myRecordByDate[d.ymd])),
    [monthDays, myRecordByDate]
  );

  function toggleHariMinggu(val) {
    setHariMinggu((prev) =>
      prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]
    );
  }

  function handleFilePick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateClientFile(file, maxUploadMb);
    if (err) {
      setFormError(err);
      return;
    }
    setFormError('');
    setPickedFile(file);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!tanggalMulai) {
      setFormError('Tanggal wajib diisi.');
      return;
    }
    if (mode === 'rentang' && tanggalSelesai && tanggalSelesai < tanggalMulai) {
      setFormError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const saveRes = await apiRequest('absensi.save', {
        user_id: activeUserId,
        tanggal_mulai: tanggalMulai,
        tanggal_selesai: mode === 'rentang' ? tanggalSelesai : tanggalMulai,
        hari_minggu: mode === 'rentang' ? hariMinggu : [],
        status,
        jenis_cuti: status === 'Cuti' ? jenisCuti : '',
        keterangan: keterangan.trim(),
        termasuk_hari_libur: bolehLibur && termasukLibur
      });

      const warnings = [];
      if (saveRes.warning) {
        warnings.push(saveRes.warning);
      }

      let bukti = null;
      if (pickedFile && saveRes.ids?.length) {
        try {
          const base64 = await readFileAsBase64(pickedFile);
          const upRes = await apiRequest('absensi.uploadBukti', {
            absensi_ids: saveRes.ids,
            nama: pickedFile.name,
            content_base64: base64
          });
          bukti = upRes.bukti;
          if (upRes.warning) {
            warnings.push(upRes.warning);
          }
        } catch (upErr) {
          warnings.push(`Rencana tersimpan, tetapi file bukti gagal diunggah: ${upErr.message}`);
        }
      }

      setKeterangan('');
      setPickedFile(null);

      const skipNote = saveRes.skipped_non_working > 0
        ? ` (${saveRes.skipped_non_working} hari akhir pekan/libur dilewati).`
        : '.';
      const gantiNote = saveRes.updated_count > 0
        ? ` ${saveRes.updated_count} tanggal yang sudah terisi diganti.`
        : '';
      const defaultMsg = `Tersimpan ${saveRes.saved_count} tanggal (${status}) untuk ${activeMember.nama}${skipNote}${gantiNote}`;

      onSaved({
        type: warnings.length ? 'warning' : 'success',
        message: warnings.length ? `${defaultMsg} ${warnings.join(' ')}` : defaultMsg
      }, (lama, bulanTampil) => gabungItems(lama, saveRes.items || [], bulanTampil, bukti));
    } catch (err) {
      setFormError(err.message || 'Gagal menyimpan rencana kehadiran.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="detail-grid abs-rencana-grid">
      {/* Kolom kiri: Formulir pengisian & info saldo cuti */}
      <div className="detail-col">
        <section className="panel" aria-labelledby="saldo-cuti-heading">
          <div className="panel-header">
            <h2 id="saldo-cuti-heading" className="panel-title">
              Saldo Cuti Tahunan {tahun} {isAdmin && activeUserId !== currentUser?.id ? `— ${activeMember.nama}` : ''}
            </h2>
            {activeSaldo && (
              <span className={activeSaldo.sisa < 0 ? 'badge badge-terlambat' : 'badge badge-wfh'}>
                Sisa: {activeSaldo.sisa} hari
              </span>
            )}
          </div>
          <div className="panel-body">
            {activeSaldo ? (
              <div className="abs-saldo-summary">
                <div className="abs-saldo-item">
                  <span className="form-hint">
                    {tahun <= 2026 ? 'Sisa Awal 2026' : 'Jatah Tahunan'}
                  </span>
                  <strong>{activeSaldo.saldo_awal} hari</strong>
                </div>
                {tahun >= 2027 && (
                  <div className="abs-saldo-item">
                    <span className="form-hint">Sisa Tahun Lalu</span>
                    <strong>{activeSaldo.sisa_tahun_lalu} hari</strong>
                  </div>
                )}
                <div className="abs-saldo-item">
                  <span className="form-hint">{tahun <= 2026 ? 'Terpakai Sejak Diisi' : 'Terpakai'}</span>
                  <strong>{activeSaldo.terpakai} hari</strong>
                </div>
                <div className="abs-saldo-item">
                  <span className="form-hint">Sisa Saat Ini</span>
                  <strong className={activeSaldo.sisa < 0 ? 'text-danger' : ''}>
                    {activeSaldo.sisa} hari
                  </strong>
                </div>
              </div>
            ) : (
              <p className="form-hint" style={{ margin: 0 }}>
                Data saldo cuti tidak tersedia.
              </p>
            )}

            {activeSaldo?.belum_diatur && (
              <p className="form-hint" style={{ margin: '8px 0 0' }}>
                Sisa cuti awal 2026 belum diisi admin di tab Pengaturan Absensi.
              </p>
            )}
            {pengaturan?.cuti_bersama_potong_saldo && (
              <p className="form-hint" style={{ margin: '8px 0 0' }}>
                Pengaturan aktif: Cuti bersama ikut memotong saldo ({activeSaldo?.potong_cuti_bersama || 0} hari).
              </p>
            )}
          </div>
        </section>

        <section className="panel" aria-labelledby="form-rencana-heading">
          <div className="panel-header">
            <h2 id="form-rencana-heading" className="panel-title">
              Isi Rencana Kehadiran
            </h2>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <ErrorBanner message={formError} />

              {saldoWarning && (
                <div className="alert alert-warning" role="status">
                  <div className="alert-content">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>{saldoWarning}</span>
                  </div>
                </div>
              )}

              {isAdmin && (
                <div className="form-field">
                  <label htmlFor="abs-target-user" className="form-label">
                    Isi Untuk Anggota
                  </label>
                  <select
                    id="abs-target-user"
                    className="form-select"
                    value={activeUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    disabled={saving}
                  >
                    {anggota.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nama}{u.id === currentUser?.id ? ' (Saya)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="form-field">
                <span className="form-label">Mode Pengisian</span>
                <div className="view-toggle" role="group" aria-label="Pilih mode tanggal">
                  <button
                    type="button"
                    className={mode === 'satu' ? 'view-toggle-btn active' : 'view-toggle-btn'}
                    onClick={() => setMode('satu')}
                    disabled={saving}
                  >
                    Satu Tanggal
                  </button>
                  <button
                    type="button"
                    className={mode === 'rentang' ? 'view-toggle-btn active' : 'view-toggle-btn'}
                    onClick={() => setMode('rentang')}
                    disabled={saving}
                  >
                    Rentang Tanggal / Rutin
                  </button>
                </div>
              </div>

              <div className={mode === 'rentang' ? 'form-grid-2' : ''}>
                <div className="form-field">
                  <label htmlFor="abs-tgl-mulai" className="form-label">
                    {mode === 'rentang' ? 'Tanggal Mulai' : 'Tanggal'}
                  </label>
                  <input
                    id="abs-tgl-mulai"
                    type="date"
                    className="form-input"
                    value={tanggalMulai}
                    onChange={(e) => {
                      setTanggalMulai(e.target.value);
                      if (mode === 'rentang' && tanggalSelesai < e.target.value) {
                        setTanggalSelesai(e.target.value);
                      }
                    }}
                    required
                    disabled={saving}
                  />
                </div>

                {mode === 'rentang' && (
                  <div className="form-field">
                    <label htmlFor="abs-tgl-selesai" className="form-label">
                      Tanggal Selesai
                    </label>
                    <input
                      id="abs-tgl-selesai"
                      type="date"
                      className="form-input"
                      value={tanggalSelesai}
                      onChange={(e) => setTanggalSelesai(e.target.value)}
                      required
                      disabled={saving}
                    />
                  </div>
                )}
              </div>

              {mode === 'rentang' && (
                <div className="form-field">
                  <span className="form-label">Pilih Hari Tertentu (opsional)</span>
                  <div className="abs-weekday-row" role="group" aria-label="Filter hari dalam minggu">
                    {HARI_MINGGU_OPTIONS.map((h) => {
                      const checked = hariMinggu.includes(h.value);
                      return (
                        <label
                          key={h.value}
                          className={checked ? 'abs-weekday-pill active' : 'abs-weekday-pill'}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleHariMinggu(h.value)}
                            disabled={saving}
                          />
                          <span>{h.short}</span>
                        </label>
                      );
                    })}
                  </div>
                  <span className="form-hint">
                    Kosongkan untuk mengisi semua hari kerja dalam rentang. Contoh: centang <strong>Jum</strong> untuk WFH tiap Jumat.
                  </span>
                </div>
              )}

              <div className="form-grid-2">
                <div className="form-field">
                  <label htmlFor="abs-status" className="form-label">
                    Status Kehadiran
                  </label>
                  <select
                    id="abs-status"
                    className="form-select"
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      if (!STATUS_BOLEH_LIBUR.includes(e.target.value)) {
                        setTermasukLibur(false);
                      }
                    }}
                    disabled={saving}
                  >
                    {ABSENSI_STATUS_LIST.map((st) => (
                      <option key={st.key} value={st.key}>{st.label}</option>
                    ))}
                  </select>
                </div>

                {status === 'Cuti' && (
                  <div className="form-field">
                    <label htmlFor="abs-jenis-cuti" className="form-label">
                      Jenis Cuti
                    </label>
                    <select
                      id="abs-jenis-cuti"
                      className="form-select"
                      value={jenisCuti}
                      onChange={(e) => setJenisCuti(e.target.value)}
                      disabled={saving}
                    >
                      {JENIS_CUTI_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {bolehLibur && (
                <label className="checkbox-item">
                  <input
                    type="checkbox"
                    checked={termasukLibur}
                    onChange={(e) => setTermasukLibur(e.target.checked)}
                    disabled={saving}
                  />
                  <span>Termasuk hari libur (Sabtu, Minggu, dan tanggal merah)</span>
                </label>
              )}

              <div className="form-field">
                <label htmlFor="abs-ket" className="form-label">
                  Keterangan (opsional)
                </label>
                <textarea
                  id="abs-ket"
                  className="form-textarea"
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  placeholder="Contoh: Dinas luar ke Surabaya, surat dokter, atau keperluan cuti"
                  disabled={saving}
                />
                <span className="form-hint">
                  Hanya pemilik data dan admin yang bisa melihat keterangan ini.
                </span>
              </div>

              <div className="form-field">
                <span className="form-label">Upload Bukti (opsional)</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <FileButton onChange={handleFilePick} multiple={false} disabled={saving}>
                    <Upload size={14} aria-hidden="true" />
                    Pilih File Bukti
                  </FileButton>
                  {pickedFile && (
                    <span className="form-hint">
                      {pickedFile.name} ({formatUkuranFile(pickedFile.size)})
                      {' '}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm btn-hapus"
                        onClick={() => setPickedFile(null)}
                        disabled={saving}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </span>
                  )}
                </div>
                <span className="form-hint">
                  Surat tugas, surat dokter, dsb. Hanya bisa dibuka pemilik data dan admin (maks. {maxUploadMb} MB).
                </span>
              </div>

              <div className="abs-form-footer">
                <span className="form-hint">
                  Akan menyimpan <strong>{estimasi.total} hari</strong>
                  {estimasi.skipped > 0 ? ` (${estimasi.skipped} akhir pekan/libur dilewati)` : ''}.
                </span>
                <button type="submit" className="btn btn-primary" disabled={saving || estimasi.total === 0}>
                  {saving ? 'Menyimpan...' : 'Simpan Rencana'}
                </button>
              </div>
            </div>
          </form>
        </section>
      </div>

      {/* Kolom kanan: Daftar catatan bulan aktif untuk anggota terpilih */}
      <div className="detail-col">
        <section className="panel" aria-labelledby="daftar-rencana-heading">
          <div className="panel-header">
            <h2 id="daftar-rencana-heading" className="panel-title">
              Jadwal {activeMember.nama} — {formatBulanLabel(bulan)}
            </h2>
            <span className="form-hint">
              {listRows.filter((d) => Boolean(myRecordByDate[d.ymd])).length} dari {listRows.length} hari terisi
            </span>
          </div>

          <table className="data-table abs-jadwal">
            <thead>
              <tr>
                <th>Tanggal &amp; Status</th>
                <th>Keterangan &amp; Bukti</th>
                <th style={{ textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {listRows.map((day) => {
                const rec = myRecordByDate[day.ymd] || null;
                const st = rec ? getStatusInfo(rec.status) : null;
                return (
                  <tr key={day.ymd} className={day.ymd === hariIni ? 'abs-row-today' : ''}>
                    <td className="cell-nowrap">
                      <strong>{day.hariSingkat}, {formatTanggal(day.ymd)}</strong>
                      {day.libur && <span className="cell-sub">{day.libur.nama}</span>}
                      <div style={{ marginTop: '4px' }}>
                      {rec ? (
                        <span className={st.badgeClass}>
                          {rec.status}
                          {rec.status === 'Cuti' && rec.jenis_cuti ? ` · ${rec.jenis_cuti}` : ''}
                        </span>
                      ) : (
                        <span className="badge badge-belum">Belum diisi</span>
                      )}
                      </div>
                    </td>
                    <td>
                      {rec ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {rec.keterangan ? (
                            <span>{rec.keterangan}</span>
                          ) : (
                            <span className="form-hint">-</span>
                          )}
                          {rec.bukti && (
                            <div className="file-actions">
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm abs-bukti-nama"
                                title={rec.bukti.nama}
                                onClick={() => onPreviewFile(rec.bukti)}
                              >
                                <Eye size={13} aria-hidden="true" />
                                <span className="abs-bukti-teks">{rec.bukti.nama}</span>
                              </button>
                              <a
                                href={getDriveViewUrl(rec.bukti.drive_file_id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-ghost btn-sm"
                                title="Buka di Drive"
                              >
                                <ExternalLink size={13} aria-hidden="true" />
                              </a>
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="form-hint">-</span>
                      )}
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onSelectCell({ member: activeMember, day, record: rec })}
                        >
                          <Pencil size={13} aria-hidden="true" />
                          {rec ? 'Ubah' : 'Isi'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
