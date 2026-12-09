import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import {
  ErrorBanner,
  SkeletonTable,
  StatusNotice
} from '../../components/Feedback.jsx';
import { todayWibYmd } from '../../lib/format.js';
import FilePreviewModal from '../surat/FilePreviewModal.jsx';
import { formatBulanLabel, shiftBulan } from './absensiConstants.js';
import AbsensiDetailModal from './AbsensiDetailModal.jsx';
import PengaturanAbsensiTab from './PengaturanAbsensiTab.jsx';
import RekapTab from './RekapTab.jsx';
import RencanaSayaTab from './RencanaSayaTab.jsx';
import WfhTab from './WfhTab.jsx';
import { useSaatUnggahSelesai } from '../../components/StatusUnggah.jsx';

const BASE_TABS = [
  { key: 'rencana', label: 'Rencana Saya' },
  { key: 'wfh', label: 'Laporan WFH' },
  { key: 'rekap', label: 'Rekap' }
];

export default function AbsensiPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const tabs = isAdmin
    ? [...BASE_TABS, { key: 'pengaturan', label: 'Pengaturan Absensi' }]
    : BASE_TABS;
  const validTabKeys = tabs.map((t) => t.key);

  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab');
  const activeTab = validTabKeys.includes(paramTab) ? paramTab : 'rencana';

  const currentMonthWib = todayWibYmd().slice(0, 7);
  const [bulan, setBulan] = useState(currentMonthWib);

  const [data, setData] = useState(null);
  const [allHariLibur, setAllHariLibur] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  const [selectedCell, setSelectedCell] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);

  // Klik bulan berturut-turut: hanya jawaban permintaan terakhir yang dipakai.
  const urutan = useRef(0);

  const loadData = useCallback(async () => {
    const nomor = ++urutan.current;
    const lama = dataTerakhir('absensi.list', { bulan });
    if (lama) setData(lama);
    setLoading(true);
    setError('');
    try {
      const [absRes, hlRes] = await Promise.all([
        apiRequest('absensi.list', { bulan }),
        apiRequest('harilibur.list')
      ]);
      if (nomor !== urutan.current) return;
      setData(absRes);
      setAllHariLibur(hlRes.items || []);
    } catch (err) {
      if (nomor === urutan.current) setError(err.message || 'Gagal memuat data absensi.');
    } finally {
      if (nomor === urutan.current) setLoading(false);
    }
  }, [bulan]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Bukti diunggah di latar belakang: tampilkan hasilnya begitu selesai.
  useSaatUnggahSelesai(loadData);

  function handleTabChange(nextKey) {
    setSearchParams({ tab: nextKey }, { replace: true });
  }

  // `ubahItems` menerapkan jawaban server ke layar tanpa menunggu muat ulang.
  function handleSaved(nextNotice, ubahItems) {
    if (nextNotice) {
      setNotice(nextNotice);
    }
    if (ubahItems) {
      setData((lama) => (lama ? { ...lama, items: ubahItems(lama.items, lama.bulan) } : lama));
    }
    loadData();
  }

  const memuatAwal = loading && !data;

  return (
    <>
      <div className="page-header no-print">
        <div>
          <h1 className="page-title">Absensi &amp; Rencana Kehadiran</h1>
          <p className="page-subtitle">
            Rencanakan jadwal WFO, WFH, cuti, sakit, dinas luar, atau tugas belajar tim Unit Bangkom.
          </p>
        </div>

        {activeTab !== 'pengaturan' && (
          <div className="month-nav" aria-label="Navigasi bulan">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setBulan((prev) => shiftBulan(prev, -1))}
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft size={15} aria-hidden="true" />
            </button>
            <input
              type="month"
              className="form-input month-input"
              value={bulan}
              onChange={(e) => {
                if (/^\d{4}-\d{2}$/.test(e.target.value)) {
                  setBulan(e.target.value);
                }
              }}
              aria-label="Pilih bulan"
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setBulan((prev) => shiftBulan(prev, 1))}
              aria-label="Bulan berikutnya"
            >
              <ChevronRight size={15} aria-hidden="true" />
            </button>
            {bulan !== currentMonthWib && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setBulan(currentMonthWib)}
              >
                Bulan Ini
              </button>
            )}
          </div>
        )}
      </div>

      <div className="notice-stack no-print">
        <ErrorBanner message={error} onRetry={loadData} />
        {notice && (
          <StatusNotice
            type={notice.type}
            message={notice.message}
            onClose={() => setNotice(null)}
          />
        )}
      </div>

      <div className="tabs-bar no-print" role="tablist" aria-label="Menu absensi">
        {tabs.map((tab) => {
          const isActive = tab.key === activeTab;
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
            </button>
          );
        })}
        {activeTab !== 'pengaturan' && (
          <span className="filter-meta" style={{ paddingRight: '4px' }}>
            {formatBulanLabel(bulan)}
            {loading && data ? ' · Memperbarui...' : ''}
          </span>
        )}
      </div>

      {activeTab === 'pengaturan' && isAdmin ? (
        <PengaturanAbsensiTab
          defaultTahun={Number(bulan.slice(0, 4))}
          onChanged={loadData}
        />
      ) : memuatAwal ? (
        <section className="panel">
          <SkeletonTable rows={8} cols={6} />
        </section>
      ) : data ? (
        <>
          {activeTab === 'rencana' && (
            <RencanaSayaTab
              bulan={data.bulan}
              tahun={data.tahun}
              hariIni={data.hari_ini}
              anggota={data.anggota}
              items={data.items}
              hariLibur={data.hari_libur}
              allHariLibur={allHariLibur}
              saldoSaya={data.saldo_saya}
              saldoTim={data.saldo_tim}
              pengaturan={data.pengaturan}
              currentUser={user}
              onSelectCell={setSelectedCell}
              onPreviewFile={setPreviewFile}
              onSaved={handleSaved}
            />
          )}

          {activeTab === 'wfh' && (
            <WfhTab
              bulan={data.bulan}
              hariIni={data.hari_ini}
              anggota={data.anggota}
              items={data.items}
              hariLibur={data.hari_libur}
              currentUser={user}
              maxUploadMb={data.pengaturan?.max_upload_mb || 20}
              onPreviewFile={setPreviewFile}
              onSaved={handleSaved}
            />
          )}

          {activeTab === 'rekap' && (
            <RekapTab
              bulan={data.bulan}
              anggota={data.anggota}
              items={data.items}
              hariLibur={data.hari_libur}
            />
          )}
        </>
      ) : null}

      <AbsensiDetailModal
        open={Boolean(selectedCell)}
        target={selectedCell}
        currentUser={user}
        maxUploadMb={data?.pengaturan?.max_upload_mb || 20}
        onPreviewFile={setPreviewFile}
        onSaved={handleSaved}
        onClose={() => setSelectedCell(null)}
      />

      <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
    </>
  );
}
