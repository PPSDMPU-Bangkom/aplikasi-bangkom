import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { FileText, Paperclip, Plus, Search } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import {
  EmptyState,
  ErrorBanner,
  SkeletonTable,
  StatusNotice
} from '../../components/Feedback.jsx';
import { formatTanggal, readFileAsBase64 } from '../../lib/format.js';
import {
  BULAN_OPTIONS,
  JENIS_LABEL_MAP,
  JENIS_TABS,
  SIFAT_OPTIONS,
  getSuratStatusInfo
} from './suratConstants.js';
import SuratFormModal from './SuratFormModal.jsx';

const VALID_TAB_KEYS = JENIS_TABS.map((t) => t.key);

export default function SuratPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramJenis = searchParams.get('jenis');
  const activeJenis = VALID_TAB_KEYS.includes(paramJenis) ? paramJenis : 'masuk';

  const [allItems, setAllItems] = useState(() => dataTerakhir('surat.list')?.items || []);
  const [anggota, setAnggota] = useState(() =>
    (dataTerakhir('anggota.list')?.items || []).filter((u) => u.aktif)
  );
  const [maxUploadMb, setMaxUploadMb] = useState(() => dataTerakhir('surat.list')?.max_upload_mb || 20);
  const [loading, setLoading] = useState(() => !dataTerakhir('surat.list'));
  const [error, setError] = useState('');
  // Bisa berisi peringatan titipan dari halaman detail setelah menghapus dokumen.
  const location = useLocation();
  const [notice, setNotice] = useState(location.state?.notice || null);

  // Saringan daftar
  const [search, setSearch] = useState('');
  const [filterTahun, setFilterTahun] = useState('');
  const [filterBulan, setFilterBulan] = useState('');
  const [filterSifat, setFilterSifat] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPic, setFilterPic] = useState('');
  const [sortBy, setSortBy] = useState('terbaru');

  // Modal tambah dokumen
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [saveError, setSaveError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(!dataTerakhir('surat.list'));
    setError('');
    try {
      const [suratRes, anggotaRes] = await Promise.all([
        apiRequest('surat.list'),
        apiRequest('anggota.list')
      ]);
      setAllItems(suratRes.items || []);
      setMaxUploadMb(suratRes.max_upload_mb || 20);
      setAnggota((anggotaRes.items || []).filter((u) => u.aktif));
    } catch (err) {
      setError(err.message || 'Gagal memuat daftar persuratan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function handleTabChange(nextJenis) {
    // Pilihan tahun berbeda per tab, jadi jangan dibawa ke tab lain.
    setFilterTahun('');
    setSearchParams({ jenis: nextJenis }, { replace: true });
  }

  const countByJenis = useMemo(() => {
    const counts = {};
    for (const tab of JENIS_TABS) {
      counts[tab.key] = 0;
    }
    for (const item of allItems) {
      if (item.jenis in counts) {
        counts[item.jenis] += 1;
      }
    }
    return counts;
  }, [allItems]);

  const tabItems = useMemo(
    () => allItems.filter((item) => item.jenis === activeJenis),
    [allItems, activeJenis]
  );

  const suratMasukOptions = useMemo(
    () => allItems.filter((item) => item.jenis === 'masuk'),
    [allItems]
  );

  const tahunOptions = useMemo(() => {
    const set = new Set();
    for (const item of tabItems) {
      if (item.tahun) {
        set.add(String(item.tahun));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [tabItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tabItems.filter((item) => {
      if (q) {
        const hay = [
          item.nomor_surat,
          item.no_agenda,
          item.perihal,
          item.asal_tujuan,
          item.ringkasan
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) {
          return false;
        }
      }
      if (filterTahun && String(item.tahun) !== filterTahun) {
        return false;
      }
      if (filterBulan) {
        const tgl = (item.jenis === 'masuk' || item.jenis === 'keluar')
          ? (item.tanggal_terima_kirim || item.tanggal_surat)
          : item.tanggal_surat;
        if (!tgl || tgl.slice(5, 7) !== filterBulan) {
          return false;
        }
      }
      if (filterSifat && item.sifat !== filterSifat) {
        return false;
      }
      if (filterStatus === 'belum_terlaksana' && item.terlaksana) {
        return false;
      }
      if (filterStatus === 'terlaksana' && !item.terlaksana) {
        return false;
      }
      if (filterStatus === 'terlambat' && !item.terlambat) {
        return false;
      }
      if (filterPic && !(item.penerima_ids || []).includes(filterPic)) {
        return false;
      }
      return true;
    });

    if (sortBy === 'deadline') {
      return [...list].sort((a, b) => {
        // Dokumen dengan deadline lebih dekat di atas; tanpa deadline di bawah.
        if (a.effective_deadline && b.effective_deadline) {
          return a.effective_deadline.localeCompare(b.effective_deadline);
        }
        if (a.effective_deadline) return -1;
        if (b.effective_deadline) return 1;
        return String(b.created_at).localeCompare(String(a.created_at));
      });
    }

    return [...list].sort((a, b) =>
      String(b.created_at).localeCompare(String(a.created_at))
    );
  }, [
    tabItems,
    search,
    filterTahun,
    filterBulan,
    filterSifat,
    filterStatus,
    filterPic,
    sortBy
  ]);

  const hasActiveFilter = Boolean(
    search.trim() || filterTahun || filterBulan || filterSifat || filterStatus || filterPic
  );

  function resetFilters() {
    setSearch('');
    setFilterTahun('');
    setFilterBulan('');
    setFilterSifat('');
    setFilterStatus('');
    setFilterPic('');
  }

  function openCreateModal() {
    setSaveError('');
    setUploadStatusText('');
    setFormOpen(true);
  }

  async function handleCreateSubmit(formData) {
    setSaving(true);
    setSaveError('');
    setUploadStatusText('');

    try {
      const { files, ...payload } = formData;
      const res = await apiRequest('surat.create', payload);
      const createdId = res.item.id;

      const failedUploads = [];
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setUploadStatusText(`Mengunggah file ${i + 1} dari ${files.length}...`);
        try {
          const base64 = await readFileAsBase64(file);
          await apiRequest('surat.uploadFile', {
            surat_id: createdId,
            nama: file.name,
            content_base64: base64
          });
        } catch (uploadErr) {
          failedUploads.push(`${file.name} (${uploadErr.message})`);
        }
      }

      setFormOpen(false);
      setUploadStatusText('');

      if (failedUploads.length > 0) {
        setNotice({
          type: 'warning',
          message: `Dokumen tersimpan, tetapi sebagian file gagal diunggah: ${failedUploads.join('; ')}. Unggah ulang dari halaman detail.`
        });
      } else if (res.warning) {
        setNotice({ type: 'warning', message: res.warning });
      } else {
        setNotice({
          type: 'success',
          message: `${JENIS_LABEL_MAP[activeJenis]} berhasil dicatat.`
        });
      }

      loadData();
    } catch (err) {
      setSaveError(err.message || 'Gagal menyimpan dokumen.');
    } finally {
      setSaving(false);
      setUploadStatusText('');
    }
  }

  const isMasukKeluar = activeJenis === 'masuk' || activeJenis === 'keluar';

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Persuratan</h1>
          <p className="page-subtitle">
            Dokumentasi surat masuk, surat keluar, SK, nota dinas, dan surat tugas beserta disposisinya.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={16} aria-hidden="true" />
          Catat {JENIS_TABS.find((t) => t.key === activeJenis)?.label}
        </button>
      </div>

      <ErrorBanner message={error} onRetry={loadData} />

      {notice && (
        <StatusNotice
          type={notice.type}
          message={notice.message}
          onClose={() => setNotice(null)}
        />
      )}

      <div className="tabs-bar" role="tablist" aria-label="Jenis dokumen persuratan">
        {JENIS_TABS.map((tab) => {
          const isActive = tab.key === activeJenis;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={isActive ? 'tab-btn active' : 'tab-btn'}
              onClick={() => handleTabChange(tab.key)}
            >
              <span>{tab.label}</span>
              {!loading && <span className="tab-count">{countByJenis[tab.key]}</span>}
            </button>
          );
        })}
      </div>

      <section className="panel">
        <div className="filter-bar">
          <div className="search-box" style={{ width: '240px' }}>
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              className="search-input"
              placeholder="Cari nomor, perihal, asal..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Cari dokumen"
            />
          </div>

          <select
            className="filter-select"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            aria-label="Saring status"
          >
            <option value="">Semua status</option>
            <option value="belum_terlaksana">Belum Terlaksana</option>
            <option value="terlambat">Terlambat</option>
            <option value="terlaksana">Terlaksana</option>
          </select>

          <select
            className="filter-select"
            value={filterTahun}
            onChange={(e) => setFilterTahun(e.target.value)}
            aria-label="Saring tahun"
          >
            <option value="">Semua tahun</option>
            {tahunOptions.map((th) => (
              <option key={th} value={th}>{th}</option>
            ))}
          </select>

          <select
            className="filter-select"
            value={filterBulan}
            onChange={(e) => setFilterBulan(e.target.value)}
            aria-label="Saring bulan"
          >
            <option value="">Semua bulan</option>
            {BULAN_OPTIONS.map((b) => (
              <option key={b.value} value={b.value}>{b.label}</option>
            ))}
          </select>

          <select
            className="filter-select"
            value={filterSifat}
            onChange={(e) => setFilterSifat(e.target.value)}
            aria-label="Saring sifat"
          >
            <option value="">Semua sifat</option>
            {SIFAT_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            className="filter-select"
            value={filterPic}
            onChange={(e) => setFilterPic(e.target.value)}
            aria-label="Saring PIC"
          >
            <option value="">Semua PIC</option>
            {anggota.map((u) => (
              <option key={u.id} value={u.id}>{u.nama}</option>
            ))}
          </select>

          <select
            className="filter-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Urutkan daftar"
          >
            <option value="terbaru">Urut: Terbaru</option>
            <option value="deadline">Urut: Deadline terdekat</option>
          </select>

          {hasActiveFilter && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
              Reset
            </button>
          )}

          <span className="filter-meta">
            {filteredItems.length} dari {tabItems.length} dokumen
          </span>
        </div>

        {loading ? (
          <SkeletonTable rows={6} cols={6} />
        ) : filteredItems.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={
              hasActiveFilter
                ? 'Tidak ada dokumen yang cocok'
                : `Belum ada ${JENIS_LABEL_MAP[activeJenis]}`
            }
            description={
              hasActiveFilter
                ? 'Ubah kata kunci pencarian atau setel ulang saringan.'
                : `Klik tombol di bawah untuk mencatat ${JENIS_LABEL_MAP[activeJenis]} pertama.`
            }
            action={
              hasActiveFilter ? (
                <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                  Reset Saringan
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                  <Plus size={16} aria-hidden="true" />
                  Catat {JENIS_TABS.find((t) => t.key === activeJenis)?.label}
                </button>
              )
            }
          />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Nomor Dokumen</th>
                <th>{isMasukKeluar ? (activeJenis === 'masuk' ? 'Diterima' : 'Dikirim') : 'Tgl Surat'}</th>
                <th>Perihal &amp; {activeJenis === 'masuk' ? 'Asal' : activeJenis === 'keluar' ? 'Tujuan' : 'Keterangan'}</th>
                <th>PIC</th>
                <th>Deadline</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => {
                const st = getSuratStatusInfo(item.status);
                const tglUtama = isMasukKeluar
                  ? (item.tanggal_terima_kirim || item.tanggal_surat)
                  : item.tanggal_surat;
                const sifatPenting = item.sifat === 'Segera' || item.sifat === 'Sangat Segera';

                return (
                  <tr key={item.id}>
                    <td className="cell-nowrap">
                      <Link to={`/persuratan/${item.id}`} className="table-link">
                        {item.nomor_surat}
                      </Link>
                      {item.no_agenda && (
                        <span className="cell-sub">Agenda: {item.no_agenda}</span>
                      )}
                      {item.file_count > 0 && (
                        <span className="file-count-inline" title={`${item.file_count} file terlampir`}>
                          <Paperclip size={12} aria-hidden="true" />
                          {item.file_count} file
                        </span>
                      )}
                    </td>
                    <td className="cell-nowrap">
                      {formatTanggal(tglUtama)}
                      {isMasukKeluar && item.tanggal_surat && (
                        <span className="cell-sub">Surat: {formatTanggal(item.tanggal_surat)}</span>
                      )}
                    </td>
                    <td>
                      <Link to={`/persuratan/${item.id}`} className="table-link">
                        {item.perihal}
                      </Link>
                      <div className="cell-meta-row">
                        {item.asal_tujuan && (
                          <span className="text-sifat-biasa">{item.asal_tujuan}</span>
                        )}
                        {item.sifat && item.sifat !== 'Biasa' && (
                          <span className={sifatPenting ? 'text-sifat-penting' : 'text-sifat-biasa'}>
                            &middot; {item.sifat}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      {item.penerima_nama && item.penerima_nama.length > 0 ? (
                        item.penerima_nama.map((nama, i) => <div key={i}>{nama}</div>)
                      ) : (
                        <span className="form-hint">-</span>
                      )}
                    </td>
                    <td>
                      <div className="deadline-cell">
                        <span>
                          {item.effective_deadline ? formatTanggal(item.effective_deadline) : '-'}
                        </span>
                        {item.terlambat && (
                          <span className="badge badge-terlambat">Terlambat</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className={st.badgeClass}>{st.label}</span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <Link to={`/persuratan/${item.id}`} className="btn btn-secondary btn-sm">
                          Detail
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <SuratFormModal
        open={formOpen}
        jenis={activeJenis}
        initialData={null}
        suratMasukOptions={suratMasukOptions}
        maxUploadMb={maxUploadMb}
        loading={saving}
        uploadStatusText={uploadStatusText}
        serverError={saveError}
        onSubmit={handleCreateSubmit}
        onClose={() => setFormOpen(false)}
      />
    </>
  );
}
