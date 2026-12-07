import React, { useMemo, useState } from 'react';
import { CalendarDays, Paperclip, Table2 } from 'lucide-react';
import { EmptyState } from '../../components/Feedback.jsx';
import {
  ABSENSI_STATUS_LIST,
  buildCalendarWeeks,
  buildMonthDays,
  getStatusInfo
} from './absensiConstants.js';

const HEADER_HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export default function KalenderTimTab({
  bulan,
  hariIni,
  anggota = [],
  items = [],
  hariLibur = [],
  currentUser,
  onSelectCell
}) {
  const [viewMode, setViewMode] = useState('tabel'); // 'tabel' | 'kalender'

  const days = useMemo(() => buildMonthDays(bulan, hariLibur), [bulan, hariLibur]);
  const weeks = useMemo(() => buildCalendarWeeks(days), [days]);

  const recordMap = useMemo(() => {
    const map = {};
    for (const item of items) {
      map[`${item.user_id}__${item.tanggal}`] = item;
    }
    return map;
  }, [items]);

  const itemsByDate = useMemo(() => {
    const map = {};
    for (const item of items) {
      if (!map[item.tanggal]) {
        map[item.tanggal] = [];
      }
      map[item.tanggal].push(item);
    }
    return map;
  }, [items]);

  const anggotaById = useMemo(() => {
    const map = {};
    for (const u of anggota) {
      map[u.id] = u;
    }
    return map;
  }, [anggota]);

  if (anggota.length === 0) {
    return (
      <section className="panel">
        <EmptyState
          icon={CalendarDays}
          title="Belum ada data anggota"
          description="Tambahkan anggota terlebih dahulu di menu Kelola Anggota."
        />
      </section>
    );
  }

  return (
    <div className="abs-stack">
      <div className="abs-legend-bar">
        <div className="abs-legend-items" aria-label="Keterangan warna status">
          {ABSENSI_STATUS_LIST.map((st) => (
            <span key={st.key} className="abs-legend-item">
              <span className={st.badgeClass}>{st.short}</span>
              <span>{st.key}</span>
            </span>
          ))}
          <span className="abs-legend-item">
            <span className="badge badge-belum">Belum diisi</span>
            <span>Hari kerja kosong</span>
          </span>
          <span className="abs-legend-item">
            <span className="badge badge-libur">Libur</span>
            <span>Tanggal merah / akhir pekan</span>
          </span>
        </div>

        <div className="view-toggle" role="group" aria-label="Tampilan kalender tim">
          <button
            type="button"
            className={viewMode === 'tabel' ? 'view-toggle-btn active' : 'view-toggle-btn'}
            onClick={() => setViewMode('tabel')}
          >
            <Table2 size={14} aria-hidden="true" />
            Tabel Tim
          </button>
          <button
            type="button"
            className={viewMode === 'kalender' ? 'view-toggle-btn active' : 'view-toggle-btn'}
            onClick={() => setViewMode('kalender')}
          >
            <CalendarDays size={14} aria-hidden="true" />
            Kalender Bulanan
          </button>
        </div>
      </div>

      {viewMode === 'tabel' ? (
        <section className="panel">
          <table className="data-table abs-matrix-table">
            <thead>
              <tr>
                <th className="abs-col-date">Tanggal</th>
                {anggota.map((u) => (
                  <th key={u.id}>
                    <div>{u.nama}</div>
                    {u.id === currentUser?.id && <span className="form-hint">(Anda)</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((day) => {
                const isToday = day.ymd === hariIni;
                const rowClasses = [
                  day.isHoliday ? 'abs-row-holiday' : day.isWeekend ? 'abs-row-weekend' : '',
                  isToday ? 'abs-row-today' : ''
                ].filter(Boolean).join(' ');

                return (
                  <tr key={day.ymd} className={rowClasses}>
                    <td className="abs-col-date">
                      <div className="abs-date-cell">
                        <span className={day.isHoliday || day.isWeekend ? 'abs-date-red' : 'abs-date-num'}>
                          {String(day.day).padStart(2, '0')} {day.hariSingkat}
                        </span>
                        {isToday && <span className="badge badge-wfo">Hari ini</span>}
                      </div>
                      {day.libur && (
                        <span className="abs-holiday-note" title={day.libur.nama}>
                          {day.libur.jenis === 'cuti_bersama' ? 'CB: ' : ''}
                          {day.libur.nama}
                        </span>
                      )}
                    </td>

                    {anggota.map((member) => {
                      const rec = recordMap[`${member.id}__${day.ymd}`] || null;
                      const stInfo = rec ? getStatusInfo(rec.status) : null;
                      const canClick = Boolean(
                        rec || currentUser?.role === 'admin' || currentUser?.id === member.id
                      );

                      return (
                        <td key={member.id} className="abs-matrix-cell">
                          {rec ? (
                            <button
                              type="button"
                              className={`abs-cell-btn ${stInfo.cellClass}`}
                              onClick={() => onSelectCell({ member, day, record: rec })}
                              title={`${member.nama} · ${rec.status}${rec.jenis_cuti ? ` (${rec.jenis_cuti})` : ''}`}
                            >
                              <span className="abs-cell-short">{stInfo.short}</span>
                              {rec.status === 'Cuti' && rec.jenis_cuti && (
                                <span className="abs-cell-sub">{rec.jenis_cuti}</span>
                              )}
                              {rec.bukti && (
                                <Paperclip size={11} aria-label="Ada bukti" />
                              )}
                            </button>
                          ) : day.isWorkingDay ? (
                            canClick ? (
                              <button
                                type="button"
                                className="abs-cell-btn abs-cell-empty-btn"
                                onClick={() => onSelectCell({ member, day, record: null })}
                                title={`Isi rencana ${member.nama} pada ${day.ymd}`}
                              >
                                Belum diisi
                              </button>
                            ) : (
                              <span className="abs-cell-empty">Belum diisi</span>
                            )
                          ) : canClick ? (
                            <button
                              type="button"
                              className="abs-cell-btn abs-cell-off-btn"
                              onClick={() => onSelectCell({ member, day, record: null })}
                              title={`Hari libur — klik untuk isi Dinas Luar / Tugas Belajar`}
                            >
                              -
                            </button>
                          ) : (
                            <span className="abs-cell-off">-</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ) : (
        <section className="panel">
          <div className="abs-cal-grid">
            {HEADER_HARI.map((hari, idx) => (
              <div
                key={hari}
                className={idx >= 5 ? 'abs-cal-head abs-cal-head-weekend' : 'abs-cal-head'}
              >
                {hari}
              </div>
            ))}

            {weeks.map((week, wIdx) =>
              week.map((day, dIdx) => {
                if (!day) {
                  return <div key={`pad-${wIdx}-${dIdx}`} className="abs-cal-day abs-cal-pad" />;
                }
                const dayItems = itemsByDate[day.ymd] || [];
                const isToday = day.ymd === hariIni;
                const filledCount = dayItems.length;
                const unfilledCount = day.isWorkingDay
                  ? Math.max(0, anggota.length - filledCount)
                  : 0;

                const cellCls = [
                  'abs-cal-day',
                  day.isHoliday ? 'abs-cal-holiday' : day.isWeekend ? 'abs-cal-weekend' : '',
                  isToday ? 'abs-cal-today' : ''
                ].filter(Boolean).join(' ');

                const myMember = anggotaById[currentUser?.id] || null;
                const myRec = myMember ? recordMap[`${myMember.id}__${day.ymd}`] || null : null;

                return (
                  <div key={day.ymd} className={cellCls}>
                    <div className="abs-cal-day-head">
                      <span className={day.isHoliday || day.isWeekend ? 'abs-date-red' : 'abs-date-num'}>
                        {day.day}
                      </span>
                      {myMember && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm abs-cal-quick"
                          onClick={() => onSelectCell({ member: myMember, day, record: myRec })}
                          title={myRec ? 'Ubah rencana saya' : 'Isi rencana saya'}
                        >
                          {myRec ? 'Ubah' : '+ Isi'}
                        </button>
                      )}
                    </div>

                    {day.libur && (
                      <div className="abs-cal-holiday-label" title={day.libur.nama}>
                        {day.libur.jenis === 'cuti_bersama' ? 'CB: ' : ''}
                        {day.libur.nama}
                      </div>
                    )}

                    <div className="abs-cal-entries">
                      {dayItems.map((rec) => {
                        const member = anggotaById[rec.user_id] || { id: rec.user_id, nama: rec.user_nama };
                        const st = getStatusInfo(rec.status);
                        return (
                          <button
                            key={rec.id}
                            type="button"
                            className={`abs-cal-chip ${st.cellClass}`}
                            onClick={() => onSelectCell({ member, day, record: rec })}
                            title={`${member.nama}: ${rec.status}${rec.jenis_cuti ? ` (${rec.jenis_cuti})` : ''}`}
                          >
                            <span className="abs-cal-chip-code">{st.short}</span>
                            <span className="abs-cal-chip-name">{member.nama}</span>
                          </button>
                        );
                      })}

                      {day.isWorkingDay && unfilledCount > 0 && (
                        <span className="abs-cal-unfilled">
                          {unfilledCount} belum diisi
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}
    </div>
  );
}
