// Hitungan kartu dan "siapa di mana hari ini" di Beranda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { agendaDekat, suratMingguIni, kehadiranHariIni } from '../frontend/src/features/beranda/ringkasan.js';

test('surat masuk minggu ini: Senin sampai hari ini; tanpa tanggal terima memakai tanggal dicatat', () => {
  const surat = [
    { tanggal_terima_kirim: '2026-12-07' }, // Senin
    { tanggal_terima_kirim: '2026-12-06' }, // Minggu sebelumnya
    { tanggal_terima_kirim: '', created_at: '2026-12-09T08:00:00+07:00' },
    { tanggal_terima_kirim: '2026-12-14' }
  ];
  assert.equal(suratMingguIni(surat, '2026-12-09'), 2);
  assert.equal(suratMingguIni(surat, '2026-12-13'), 2); // hari Minggu masih minggu yang sama
});

test('kehadiran: hanya anggota aktif, hanya catatan hari ini, yang kosong ikut aturan bawaan', () => {
  const hasil = kehadiranHariIni({
    hari_ini: '2026-12-09',
    anggota: [{ id: 'a', nama: 'Ani', aktif: true }, { id: 'b', nama: 'Budi', aktif: true }, { id: 'c', nama: 'Lama', aktif: false }],
    items: [
      { user_id: 'a', tanggal: '2026-12-09', status: 'Cuti' },
      { user_id: 'b', tanggal: '2026-12-08', status: 'WFO' }
    ]
  });
  assert.deepEqual(hasil, [{ id: 'a', nama: 'Ani', status: 'Cuti' }, { id: 'b', nama: 'Budi', status: 'WFO' }]); // Rabu
  const jumat = kehadiranHariIni({ hari_ini: '2026-12-11', anggota: [{ id: 'b', nama: 'Budi', aktif: true }], items: [] });
  assert.equal(jumat[0].status, 'WFH');
  const libur = kehadiranHariIni({ hari_ini: '2026-12-11', anggota: [{ id: 'b', nama: 'Budi', aktif: true }], items: [],
    hari_libur: [{ tanggal: '2026-12-11' }] });
  assert.equal(libur[0].status, '');
});

test('agenda dekat: dari hari ini sampai H+7, tanpa duplikat, urut tanggal', () => {
  const a = (id, mulai, selesai = mulai) => ({ id, tanggal_mulai: mulai, tanggal_selesai: selesai, jam_mulai: '' });
  const items = [a('jauh', '2026-12-17'), a('batas', '2026-12-16'), a('jalan', '2026-12-01', '2026-12-09'),
    a('lewat', '2026-12-08'), a('batas', '2026-12-16')];
  assert.deepEqual(agendaDekat(items, '2026-12-09').map((x) => x.id), ['jalan', 'batas']);
});
