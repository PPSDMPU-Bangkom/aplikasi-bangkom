import React, { useMemo } from 'react';
import { CalendarDays, Download, Printer } from 'lucide-react';
import { EmptyState } from '../../components/Feedback.jsx';
import { downloadXlsx } from '../../lib/xlsxExport.js';
import {
  ABSENSI_STATUS_LIST,
  buildMonthDays,
  formatBulanLabel,
  getStatusInfo
} from './absensiConstants.js';

export default function RekapTab({
  bulan,
  anggota = [],
  items = [],
  hariLibur = []
}) {
  const days = useMemo(() => buildMonthDays(bulan, hariLibur), [bulan, hariLibur]);
  const totalHariKerja = useMemo(
    () => days.filter((d) => d.isWorkingDay).length,
    [days]
  );

  const recordMap = useMemo(() => {
    const map = {};
    for (const item of items) {
      map[`${item.user_id}__${item.tanggal}`] = item;
    }
    return map;
  }, [items]);

  const summaryRows = useMemo(() => {
    return anggota.map((member) => {
      const counts = {
        WFO: 0,
        WFH: 0,
        Cuti: 0,
        cutiTahunan: 0,
        Sakit: 0,
        'Dinas Luar': 0,
        'Tugas Belajar': 0,
        belumDiisi: 0
      };

      for (const day of days) {
        const rec = recordMap[`${member.id}__${day.ymd}`];
        if (rec) {
          if (rec.status in counts) {
            counts[rec.status] += 1;
          }
          if (rec.status === 'Cuti' && rec.jenis_cuti === 'Tahunan' && day.isWorkingDay) {
            counts.cutiTahunan += 1;
          }
        } else if (day.isWorkingDay) {
          counts.belumDiisi += 1;
        }
      }

      return {
        member,
        counts
      };
    });
  }, [anggota, days, recordMap]);

  function handleExportExcel() {
    const labelBulan = formatBulanLabel(bulan);

    const ringkasRows = [
      [
        'Nama Anggota',
        'Hari Kerja',
        'WFO',
        'WFH',
        'Cuti (Total)',
        'Cuti Tahunan (Hari Kerja)',
        'Sakit',
        'Dinas Luar',
        'Tugas Belajar',
        'Belum Diisi'
      ],
      ...summaryRows.map(({ member, counts }) => [
        member.nama,
        totalHariKerja,
        counts.WFO,
        counts.WFH,
        counts.Cuti,
        counts.cutiTahunan,
        counts.Sakit,
        counts['Dinas Luar'],
        counts['Tugas Belajar'],
        counts.belumDiisi
      ])
    ];

    const harianHeader = [
      'Nama Anggota',
      ...days.map((d) => `${String(d.day).padStart(2, '0')} (${d.hariSingkat})`),
      'WFO',
      'WFH',
      'Cuti',
      'Sakit',
      'DL',
      'TB',
      'Belum'
    ];

    const harianRows = [
      harianHeader,
      ...summaryRows.map(({ member, counts }) => [
        member.nama,
        ...days.map((day) => {
          const rec = recordMap[`${member.id}__${day.ymd}`];
          if (rec) {
            const st = getStatusInfo(rec.status);
            return rec.status === 'Cuti' && rec.jenis_cuti
              ? `${st.short} (${rec.jenis_cuti})`
              : st.short;
          }
          if (day.libur) {
            return day.libur.jenis === 'cuti_bersama' ? 'CB' : 'LIBUR';
          }
          if (day.isWeekend) {
            return '-';
          }
          return 'Belum';
        }),
        counts.WFO,
        counts.WFH,
        counts.Cuti,
        counts.Sakit,
        counts['Dinas Luar'],
        counts['Tugas Belajar'],
        counts.belumDiisi
      ])
    ];

    downloadXlsx(`Rekap-Absensi-${bulan}.xlsx`, [
      {
        name: `Ringkasan ${labelBulan}`,
        rows: ringkasRows,
        colWidths: [26, 12, 10, 10, 13, 24, 10, 12, 14, 13],
        headerRows: 1
      },
      {
        name: `Harian ${bulan}`,
        rows: harianRows,
        colWidths: [24, ...days.map(() => 9), 7, 7, 7, 7, 7, 7, 8],
        headerRows: 1
      }
    ]);
  }

  function handlePrint() {
    window.print();
  }

  if (anggota.length === 0) {
    return (
      <section className="panel">
        <EmptyState
          icon={CalendarDays}
          title="Belum ada data untuk direkap"
          description="Tambahkan anggota terlebih dahulu di menu Kelola Anggota."
        />
      </section>
    );
  }

  return (
    <div className="abs-stack print-area">
      <div className="print-only-header">
        <h2 style={{ margin: 0 }}>Rekap Kehadiran Unit Bangkom — {formatBulanLabel(bulan)}</h2>
        <p style={{ margin: '4px 0 0', fontSize: '12px' }}>
          Jumlah hari kerja: {totalHariKerja} hari
        </p>
      </div>

      {/* Ringkasan total per status per orang */}
      <section className="panel" aria-labelledby="rekap-ringkas-heading">
        <div className="panel-header">
          <div>
            <h2 id="rekap-ringkas-heading" className="panel-title">
              Ringkasan Kehadiran — {formatBulanLabel(bulan)}
            </h2>
            <span className="form-hint">
              {totalHariKerja} hari kerja pada bulan ini (hari kerja kosong dihitung "Belum diisi").
            </span>
          </div>
          <div className="page-actions no-print">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleExportExcel}
            >
              <Download size={14} aria-hidden="true" />
              Export Excel (.xlsx)
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handlePrint}
            >
              <Printer size={14} aria-hidden="true" />
              Cetak / Simpan PDF
            </button>
          </div>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Nama Anggota</th>
              <th>WFO</th>
              <th>WFH</th>
              <th>Cuti</th>
              <th>Sakit</th>
              <th>Dinas Luar</th>
              <th>Tugas Belajar</th>
              <th>Belum Diisi</th>
            </tr>
          </thead>
          <tbody>
            {summaryRows.map(({ member, counts }) => (
              <tr key={member.id}>
                <td className="cell-name">{member.nama}</td>
                <td>{counts.WFO}</td>
                <td>{counts.WFH}</td>
                <td>
                  {counts.Cuti}
                  {counts.cutiTahunan > 0 && (
                    <span className="cell-sub">({counts.cutiTahunan} Tahunan)</span>
                  )}
                </td>
                <td>{counts.Sakit}</td>
                <td>{counts['Dinas Luar']}</td>
                <td>{counts['Tugas Belajar']}</td>
                <td>
                  {counts.belumDiisi > 0 ? (
                    <span className="badge badge-belum">{counts.belumDiisi}</span>
                  ) : (
                    <span>0</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Tabel bulanan: anggota x tanggal */}
      <section className="panel" aria-labelledby="rekap-harian-heading">
        <div className="panel-header">
          <h2 id="rekap-harian-heading" className="panel-title">
            Tabel Harian — {formatBulanLabel(bulan)}
          </h2>
          <div className="abs-legend-items">
            {ABSENSI_STATUS_LIST.map((st) => (
              <span key={st.key} className="abs-legend-item">
                <span className={st.badgeClass}>{st.short}</span>
                <span>{st.key}</span>
              </span>
            ))}
          </div>
        </div>

        <table className="data-table abs-rekap-table">
          <thead>
            <tr>
              <th className="abs-rekap-name-col">Anggota</th>
              {days.map((day) => (
                <th
                  key={day.ymd}
                  className={
                    day.isHoliday
                      ? 'abs-rekap-day-col abs-col-holiday'
                      : day.isWeekend
                        ? 'abs-rekap-day-col abs-col-weekend'
                        : 'abs-rekap-day-col'
                  }
                  title={
                    day.libur
                      ? `${day.hariPenuh}, ${day.ymd} — ${day.libur.nama}`
                      : `${day.hariPenuh}, ${day.ymd}`
                  }
                >
                  <div>{String(day.day).padStart(2, '0')}</div>
                  <div className="abs-rekap-dow">{day.hariSingkat.slice(0, 2)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {summaryRows.map(({ member }) => (
              <tr key={member.id}>
                <td className="abs-rekap-name-col cell-name">{member.nama}</td>
                {days.map((day) => {
                  const rec = recordMap[`${member.id}__${day.ymd}`];
                  if (rec) {
                    const st = getStatusInfo(rec.status);
                    return (
                      <td
                        key={day.ymd}
                        className={`abs-rekap-cell ${st.cellClass}`}
                        title={`${member.nama} · ${day.ymd}: ${rec.status}${rec.jenis_cuti ? ` (${rec.jenis_cuti})` : ''}`}
                      >
                        {st.short}
                      </td>
                    );
                  }
                  if (day.isHoliday) {
                    return (
                      <td
                        key={day.ymd}
                        className="abs-rekap-cell abs-col-holiday"
                        title={day.libur.nama}
                      >
                        {day.libur.jenis === 'cuti_bersama' ? 'CB' : 'L'}
                      </td>
                    );
                  }
                  if (day.isWeekend) {
                    return <td key={day.ymd} className="abs-rekap-cell abs-col-weekend">-</td>;
                  }
                  return (
                    <td
                      key={day.ymd}
                      className="abs-rekap-cell abs-rekap-empty"
                      title="Belum diisi"
                    >
                      &middot;
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
