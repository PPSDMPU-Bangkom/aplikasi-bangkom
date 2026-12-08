import test from 'node:test';
import assert from 'node:assert/strict';
import { nomorWa, saringPustaka } from '../frontend/src/features/pustaka/modul.js';

test('nomor WhatsApp memakai kode negara', () => {
  assert.equal(nomorWa('0812-3456-789'), '628123456789');
  assert.equal(nomorWa('+62 (812) 34'), '6281234');
  assert.equal(nomorWa(undefined), '');
});

test('saring: kategori, tahun, status, dan semua kata harus cocok', () => {
  const items = [
    { judul: 'SKKNI Avsec', kategori: 'SKKNI', data: { tahun: '2024', status: 'Berlaku', tag: 'bandara' } },
    { judul: 'PM Diklat', kategori: 'PM/KP Menhub', data: { tahun: '2020', status: 'Dicabut' } }
  ];
  const judul = (s) => saringPustaka(items, s).map((i) => i.judul);
  assert.deepEqual(judul({}), ['SKKNI Avsec', 'PM Diklat']);
  assert.deepEqual(judul({ cari: 'bandara AVSEC' }), ['SKKNI Avsec']);
  assert.deepEqual(judul({ cari: 'bandara diklat' }), []);
  assert.deepEqual(judul({ tahun: '2020', status: 'Dicabut', kategori: 'PM/KP Menhub' }), ['PM Diklat']);
});
