import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Pencil, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { apiRequest } from '../../api/client.js';
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Modal,
  SkeletonTable,
  StatusNotice
} from '../../components/Feedback.jsx';
import { formatTanggal } from '../../lib/format.js';
import PenandatanganWfh from './PenandatanganWfh.jsx';

function HariLiburFormModal({ open, initialData, loading, serverError, onSubmit, onClose }) {
  const isEdit = Boolean(initialData);
  const [tanggal, setTanggal] = useState('');
  const [nama, setNama] = useState('');
  const [jenis, setJenis] = useState('libur');
  const [formError, setFormError] = useState('');
  const namaRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setTanggal(initialData?.tanggal || '');
    setNama(initialData?.nama || '');
    setJenis(initialData?.jenis || 'libur');
    setFormError('');
    window.setTimeout(() => namaRef.current?.focus(), 0);
  }, [open, initialData?.id]);

  if (!open) return null;

  function handleSubmit(e) {
    e.preventDefault();
    if (!tanggal) {
      setFormError('Tanggal wajib diisi.');
      return;
    }
    if (!nama.trim()) {
      setFormError('Nama hari libur wajib diisi.');
      return;
    }
    setFormError('');
    onSubmit({
      id: initialData?.id || '',
      tanggal,
      nama: nama.trim(),
      jenis
    });
  }

  return (
    <Modal labelledBy="hl-modal-title" busy={loading} onClose={onClose}>
      <div className="modal-header">
        <h2 id="hl-modal-title" className="modal-title">
          {isEdit ? 'Ubah Hari Libur' : 'Tambah Hari Libur / Cuti Bersama'}
        </h2>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onClose}
          disabled={loading}
          aria-label="Tutup form"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="modal-body">
          <ErrorBanner message={formError || serverError} />

          <div className="form-field">
            <label htmlFor="hl-tanggal" className="form-label">
              Tanggal
            </label>
            <input
              id="hl-tanggal"
              type="date"
              className="form-input"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="form-field">
            <label htmlFor="hl-nama" className="form-label">
              Nama Hari Libur
            </label>
            <input
              ref={namaRef}
              id="hl-nama"
              type="text"
              className="form-input"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Idul Fitri"
              required
              disabled={loading}
            />
          </div>

          <div className="form-field">
            <label htmlFor="hl-jenis" className="form-label">
              Jenis
            </label>
            <select
              id="hl-jenis"
              className="form-select"
              value={jenis}
              onChange={(e) => setJenis(e.target.value)}
              disabled={loading}
            >
              <option value="libur">Hari Libur Nasional</option>
              <option value="cuti_bersama">Cuti Bersama</option>
            </select>
          </div>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={loading}
          >
            Batal
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function SaldoCutiFormModal({ open, item, tahun, loading, serverError, onSubmit, onClose }) {
  const [saldoAwal, setSaldoAwal] = useState('0');
  const [sisaTahunLalu, setSisaTahunLalu] = useState('0');
  const [formError, setFormError] = useState('');
  const inputRef = useRef(null);

  const isTahun2026 = tahun <= 2026;

  useEffect(() => {
    if (!open || !item) return;
    setSaldoAwal(String(item.saldo_awal ?? 0));
    setSisaTahunLalu(String(item.sisa_tahun_lalu ?? 0));
    setFormError('');
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [open, item?.user_id, tahun]);

  if (!open || !item) return null;

  function handleSubmit(e) {
    e.preventDefault();
    const awalNum = Number(saldoAwal);
    const laluNum = isTahun2026 ? 0 : Number(sisaTahunLalu);

    if (Number.isNaN(awalNum) || awalNum < 0 || awalNum > 100) {
      setFormError('Nilai saldo harus berupa angka 0 sampai 100.');
      return;
    }
    if (!isTahun2026 && (Number.isNaN(laluNum) || laluNum < 0 || laluNum > 100)) {
      setFormError('Sisa tahun lalu harus berupa angka 0 sampai 100.');
      return;
    }

    setFormError('');
    onSubmit({
      user_id: item.user_id,
      tahun,
      saldo_awal: awalNum,
      sisa_tahun_lalu: laluNum
    });
  }

  return (
    <Modal labelledBy="saldo-modal-title" busy={loading} onClose={onClose}>
      <div className="modal-header">
        <h2 id="saldo-modal-title" className="modal-title">
          {isTahun2026
            ? `Isi Sisa Cuti ${tahun} — ${item.user_nama}`
            : `Koreksi Saldo Cuti ${tahun} — ${item.user_nama}`}
        </h2>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onClose}
          disabled={loading}
          aria-label="Tutup form"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="modal-body">
          <ErrorBanner message={formError || serverError} />

          <div className="form-field">
            <label htmlFor="saldo-awal" className="form-label">
              {isTahun2026
                ? 'Sisa Cuti 2026 per Hari Ini (hari)'
                : `Jatah Cuti Tahunan ${tahun} (hari)`}
            </label>
            <input
              ref={inputRef}
              id="saldo-awal"
              type="number"
              min="0"
              max="100"
              step="1"
              className="form-input"
              value={saldoAwal}
              onChange={(e) => setSaldoAwal(e.target.value)}
              required
              disabled={loading}
            />
            {isTahun2026 && (
              <span className="form-hint">
                Masukkan sisa cuti yang masih dimiliki anggota untuk sisa tahun 2026. Saldo 2027 akan dihitung otomatis dari angka ini.
              </span>
            )}
          </div>

          {!isTahun2026 && (
            <div className="form-field">
              <label htmlFor="saldo-lalu" className="form-label">
                Sisa Tahun {tahun - 1} Dibawa (hari)
              </label>
              <input
                id="saldo-lalu"
                type="number"
                min="0"
                max="100"
                step="1"
                className="form-input"
                value={sisaTahunLalu}
                onChange={(e) => setSisaTahunLalu(e.target.value)}
                required
                disabled={loading}
              />
              <span className="form-hint">
                Hitungan otomatis saat ini: jatah {item.otomatis_saldo_awal} + bawaan {item.otomatis_sisa_tahun_lalu} hari.
              </span>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={loading}
          >
            Batal
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Menyimpan...' : 'Simpan Saldo'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function PengaturanAbsensiTab({ defaultTahun = 2026, onChanged }) {
  const [saldoTahun, setSaldoTahun] = useState(defaultTahun);
  const [saldoItems, setSaldoItems] = useState([]);
  const [hariLibur, setHariLibur] = useState([]);
  const [filterTahunLibur, setFilterTahunLibur] = useState('');

  // Pengaturan umum cuti
  const [cutiBersamaPotong, setCutiBersamaPotong] = useState(false);
  const [saldoDefault, setSaldoDefault] = useState('12');
  const [sisaMaks, setSisaMaks] = useState('6');
  const [savingRule, setSavingRule] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  // Modal saldo cuti
  const [editingSaldo, setEditingSaldo] = useState(null);
  const [saldoSaving, setSaldoSaving] = useState(false);
  const [saldoError, setSaldoError] = useState('');
  const [resetBusyId, setResetBusyId] = useState('');

  // Modal hari libur
  const [hlModalOpen, setHlModalOpen] = useState(false);
  const [editingHl, setEditingHl] = useState(null);
  const [hlSaving, setHlSaving] = useState(false);
  const [hlError, setHlError] = useState('');

  // Dialog konfirmasi hapus hari libur
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const loadPengaturanData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [saldoRes, hlRes] = await Promise.all([
        apiRequest('saldocuti.list', { tahun: saldoTahun }),
        apiRequest('harilibur.list')
      ]);
      setSaldoItems(saldoRes.items || []);
      setHariLibur(hlRes.items || []);
      if (saldoRes.pengaturan) {
        setCutiBersamaPotong(Boolean(saldoRes.pengaturan.cuti_bersama_potong_saldo));
        setSaldoDefault(String(saldoRes.pengaturan.saldo_cuti_tahunan_default ?? 12));
        setSisaMaks(String(saldoRes.pengaturan.sisa_cuti_maks ?? 6));
      }
    } catch (err) {
      setError(err.message || 'Gagal memuat pengaturan absensi.');
    } finally {
      setLoading(false);
    }
  }, [saldoTahun]);

  useEffect(() => {
    loadPengaturanData();
  }, [loadPengaturanData]);

  const tahunLiburOptions = useMemo(() => {
    const set = new Set(['2026', '2027']);
    for (const hl of hariLibur) {
      if (hl.tanggal) {
        set.add(hl.tanggal.slice(0, 4));
      }
    }
    return Array.from(set).sort();
  }, [hariLibur]);

  const filteredHariLibur = useMemo(() => {
    if (!filterTahunLibur) return hariLibur;
    return hariLibur.filter((hl) => String(hl.tanggal).startsWith(filterTahunLibur));
  }, [hariLibur, filterTahunLibur]);

  async function handleSaveRule(e) {
    e.preventDefault();
    setSavingRule(true);
    setError('');
    try {
      await apiRequest('pengaturan.updateAbsensi', {
        cuti_bersama_potong_saldo: cutiBersamaPotong,
        saldo_cuti_tahunan_default: Number(saldoDefault),
        sisa_cuti_maks: Number(sisaMaks)
      });
      setNotice({ type: 'success', message: 'Pengaturan aturan cuti berhasil disimpan.' });
      loadPengaturanData();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.message || 'Gagal menyimpan pengaturan cuti.');
    } finally {
      setSavingRule(false);
    }
  }

  async function handleSaveSaldo(formData) {
    setSaldoSaving(true);
    setSaldoError('');
    try {
      await apiRequest('saldocuti.save', formData);
      setEditingSaldo(null);
      setNotice({ type: 'success', message: `Saldo cuti tahun ${formData.tahun} berhasil disimpan.` });
      loadPengaturanData();
      if (onChanged) onChanged();
    } catch (err) {
      setSaldoError(err.message || 'Gagal menyimpan saldo cuti.');
    } finally {
      setSaldoSaving(false);
    }
  }

  async function handleResetSaldoOtomatis(item) {
    setResetBusyId(item.user_id);
    setError('');
    try {
      await apiRequest('saldocuti.save', {
        user_id: item.user_id,
        tahun: saldoTahun,
        reset_otomatis: true
      });
      setNotice({
        type: 'success',
        message: `Saldo cuti ${saldoTahun} milik ${item.user_nama} dikembalikan ke hitungan otomatis.`
      });
      loadPengaturanData();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.message || 'Gagal mengembalikan saldo otomatis.');
    } finally {
      setResetBusyId('');
    }
  }

  async function handleSaveHariLibur(formData) {
    setHlSaving(true);
    setHlError('');
    try {
      await apiRequest('harilibur.save', formData);
      setHlModalOpen(false);
      setNotice({
        type: 'success',
        message: formData.id ? 'Hari libur berhasil diperbarui.' : 'Hari libur berhasil ditambahkan.'
      });
      loadPengaturanData();
      if (onChanged) onChanged();
    } catch (err) {
      setHlError(err.message || 'Gagal menyimpan hari libur.');
    } finally {
      setHlSaving(false);
    }
  }

  async function handleConfirmDeleteHl() {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    setError('');
    try {
      await apiRequest('harilibur.delete', { id: deleteTarget.id });
      setNotice({
        type: 'success',
        message: `Hari libur "${deleteTarget.nama}" (${formatTanggal(deleteTarget.tanggal)}) dihapus.`
      });
      setHariLibur((lama) => lama.filter((x) => x.id !== deleteTarget.id));
      setDeleteTarget(null);
      loadPengaturanData();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.message || 'Gagal menghapus hari libur.');
      setDeleteTarget(null);
    } finally {
      setDeleteLoading(false);
    }
  }

  const memuatAwal = loading && saldoItems.length === 0 && hariLibur.length === 0;

  return (
    <div className="abs-stack">
      <ErrorBanner message={error} onRetry={loadPengaturanData} />
      {notice && (
        <StatusNotice
          type={notice.type}
          message={notice.message}
          onClose={() => setNotice(null)}
        />
      )}

      <PenandatanganWfh />

      {/* Bagian 1: Pengaturan aturan hitung cuti */}
      <section className="panel" aria-labelledby="aturan-cuti-heading">
        <div className="panel-header">
          <h2 id="aturan-cuti-heading" className="panel-title">
            Aturan Hitung Saldo Cuti
          </h2>
        </div>
        <form onSubmit={handleSaveRule} className="panel-body abs-rule-form">
          <div className="abs-rule-grid">
            <div className="form-field">
              <label htmlFor="cfg-default" className="form-label">
                Jatah Cuti Tahunan Default (hari)
              </label>
              <input
                id="cfg-default"
                type="number"
                min="0"
                max="60"
                className="form-input"
                value={saldoDefault}
                onChange={(e) => setSaldoDefault(e.target.value)}
                disabled={savingRule}
              />
            </div>

            <div className="form-field">
              <label htmlFor="cfg-maks" className="form-label">
                Maksimal Sisa Dibawa (hari)
              </label>
              <input
                id="cfg-maks"
                type="number"
                min="0"
                max="30"
                className="form-input"
                value={sisaMaks}
                onChange={(e) => setSisaMaks(e.target.value)}
                disabled={savingRule}
              />
            </div>
          </div>

          <label className="checkbox-item">
            <input
              type="checkbox"
              checked={cutiBersamaPotong}
              onChange={(e) => setCutiBersamaPotong(e.target.checked)}
              disabled={savingRule}
            />
            <span>Cuti bersama ikut memotong saldo Cuti Tahunan (bawaan: tidak memotong)</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingRule}>
              <Save size={14} aria-hidden="true" />
              {savingRule ? 'Menyimpan...' : 'Simpan Aturan'}
            </button>
          </div>
        </form>
      </section>

      {/* Bagian 2: Saldo Cuti per anggota */}
      <section className="panel" aria-labelledby="kelola-saldo-heading">
        <div className="panel-header">
          <div>
            <h2 id="kelola-saldo-heading" className="panel-title">
              Saldo Cuti Anggota — Tahun {saldoTahun}
            </h2>
            <span className="form-hint">
              {saldoTahun <= 2026
                ? 'Isi sisa cuti 2026 tiap orang per hari ini. Sisa akhir 2026 otomatis dibawa ke 2027 (maksimal ' + sisaMaks + ' hari).'
                : `Saldo ${saldoTahun} dihitung otomatis: ${saldoDefault} + sisa ${saldoTahun - 1} (maksimal ${sisaMaks} hari). Admin dapat mengoreksi jika perlu.`}
            </span>
          </div>

          <select
            className="filter-select"
            value={saldoTahun}
            onChange={(e) => setSaldoTahun(Number(e.target.value))}
            aria-label="Pilih tahun saldo cuti"
          >
            {[2026, 2027, 2028].map((yr) => (
              <option key={yr} value={yr}>Tahun {yr}</option>
            ))}
          </select>
        </div>

        {memuatAwal ? (
          <SkeletonTable rows={5} cols={6} />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Nama Anggota</th>
                <th>{saldoTahun <= 2026 ? 'Sisa Awal 2026' : 'Jatah Tahunan'}</th>
                {saldoTahun >= 2027 && <th>Bawaan {saldoTahun - 1}</th>}
                <th>Total Hak</th>
                <th>Terpakai</th>
                <th>Sisa</th>
                <th>Sumber</th>
                <th style={{ textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {saldoItems.map((item) => (
                <tr key={item.user_id}>
                  <td className="cell-name">{item.user_nama}</td>
                  <td>{item.saldo_awal}</td>
                  {saldoTahun >= 2027 && <td>{item.sisa_tahun_lalu}</td>}
                  <td><strong>{item.total_hak}</strong></td>
                  <td>
                    {item.terpakai}
                    {item.potong_cuti_bersama > 0 && (
                      <span className="cell-sub">
                        ({item.terpakai_cuti} cuti + {item.potong_cuti_bersama} CB)
                      </span>
                    )}
                  </td>
                  <td>
                    <span className={item.sisa < 0 ? 'badge badge-terlambat' : 'badge badge-wfh'}>
                      {item.sisa} hari
                    </span>
                  </td>
                  <td>
                    {item.belum_diatur ? (
                      <span className="badge badge-belum">Belum diatur</span>
                    ) : item.sumber === 'manual' ? (
                      <span>{saldoTahun <= 2026 ? 'Diisi admin' : 'Koreksi admin'}</span>
                    ) : (
                      <span>Otomatis</span>
                    )}
                  </td>
                  <td>
                    <div className="table-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setSaldoError('');
                          setEditingSaldo(item);
                        }}
                      >
                        <Pencil size={13} aria-hidden="true" />
                        {saldoTahun <= 2026 ? 'Isi / Ubah' : 'Koreksi'}
                      </button>
                      {saldoTahun >= 2027 && item.sumber === 'manual' && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={resetBusyId === item.user_id}
                          onClick={() => handleResetSaldoOtomatis(item)}
                          title="Kembalikan ke hitungan otomatis"
                        >
                          <RotateCcw size={13} aria-hidden="true" />
                          Otomatis
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Bagian 3: Daftar Hari Libur & Cuti Bersama */}
      <section className="panel" aria-labelledby="kelola-libur-heading">
        <div className="panel-header">
          <div>
            <h2 id="kelola-libur-heading" className="panel-title">
              Hari Libur Nasional &amp; Cuti Bersama ({filteredHariLibur.length})
            </h2>
            <span className="form-hint">
              Tanggal merah ditandai otomatis di kalender tim dan dilewati saat pengisian rentang tanggal.
            </span>
          </div>
          <div className="page-actions">
            <select
              className="filter-select"
              value={filterTahunLibur}
              onChange={(e) => setFilterTahunLibur(e.target.value)}
              aria-label="Saring tahun hari libur"
            >
              <option value="">Semua tahun</option>
              {tahunLiburOptions.map((th) => (
                <option key={th} value={th}>{th}</option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setHlError('');
                setEditingHl(null);
                setHlModalOpen(true);
              }}
            >
              <Plus size={14} aria-hidden="true" />
              Tambah Hari Libur
            </button>
          </div>
        </div>

        {memuatAwal ? (
          <SkeletonTable rows={5} cols={4} />
        ) : filteredHariLibur.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="Belum ada data hari libur"
            description="Tambahkan hari libur nasional atau cuti bersama untuk tahun ini."
          />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Nama Hari Libur</th>
                <th>Jenis</th>
                <th style={{ textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredHariLibur.map((hl) => (
                <tr key={hl.id}>
                  <td className="cell-nowrap">{formatTanggal(hl.tanggal)}</td>
                  <td className="cell-name">{hl.nama}</td>
                  <td>
                    <span className={hl.jenis === 'cuti_bersama' ? 'badge badge-cuti' : 'badge badge-libur'}>
                      {hl.jenis === 'cuti_bersama' ? 'Cuti Bersama' : 'Libur Nasional'}
                    </span>
                  </td>
                  <td>
                    <div className="table-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setHlError('');
                          setEditingHl(hl);
                          setHlModalOpen(true);
                        }}
                      >
                        <Pencil size={13} aria-hidden="true" />
                        Ubah
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm btn-hapus"
                        onClick={() => setDeleteTarget(hl)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <SaldoCutiFormModal
        open={Boolean(editingSaldo)}
        item={editingSaldo}
        tahun={saldoTahun}
        loading={saldoSaving}
        serverError={saldoError}
        onSubmit={handleSaveSaldo}
        onClose={() => setEditingSaldo(null)}
      />

      <HariLiburFormModal
        open={hlModalOpen}
        initialData={editingHl}
        loading={hlSaving}
        serverError={hlError}
        onSubmit={handleSaveHariLibur}
        onClose={() => setHlModalOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Hari Libur?"
        message={
          deleteTarget
            ? `Hari libur "${deleteTarget.nama}" pada ${formatTanggal(deleteTarget.tanggal)} akan dihapus dari kalender.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        confirmVariant="danger"
        loading={deleteLoading}
        onConfirm={handleConfirmDeleteHl}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
