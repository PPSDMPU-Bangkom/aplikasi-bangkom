// Jenis file yang pratinjaunya ditampilkan di dalam website.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isPreviewableMime } from '../frontend/src/lib/format.js';

test('semua jenis file yang boleh diunggah punya pratinjau', () => {
  const kantor = 'application/vnd.openxmlformats-officedocument.';
  for (const mime of ['application/pdf', 'image/png', 'image/jpeg', 'application/msword', 'application/vnd.ms-excel',
    'application/vnd.ms-powerpoint', `${kantor}wordprocessingml.document`, `${kantor}spreadsheetml.sheet`,
    `${kantor}presentationml.presentation`]) {
    assert.equal(isPreviewableMime(mime), true, mime);
  }
  assert.equal(isPreviewableMime('application/zip'), false);
  assert.equal(isPreviewableMime(''), false);
});
