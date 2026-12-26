import test from 'node:test';
import assert from 'node:assert/strict';
import {
  concatPcmWithPauses,
  detectWavHeader,
  wrapPcmToWav,
  parseSpreadsheetId,
} from './wavEncoder';

test('concatPcmWithPauses inserts exact silence bytes between clips', () => {
  const clipA = new Uint8Array([1, 2, 3, 4]);
  const clipB = new Uint8Array([5, 6, 7, 8]);
  // 24000 Hz * 0.5s * 2 bytes/sample = 24000 silence bytes
  const joined = concatPcmWithPauses([clipA, clipB], 24000, 0.5);
  assert.equal(joined.length, 4 + 24000 + 4);
  assert.deepEqual(Array.from(joined.slice(0, 4)), [1, 2, 3, 4]);
  assert.equal(joined[4], 0);
  assert.equal(joined[24003], 0);
  assert.deepEqual(Array.from(joined.slice(24004)), [5, 6, 7, 8]);
});

test('wrapPcmToWav builds a valid RIFF/WAVE header and never double-wraps', () => {
  const pcm = new Uint8Array(100).fill(7);
  const wav = wrapPcmToWav(pcm, 24000, 1, 16);
  assert.equal(wav.length, 144);
  assert.equal(detectWavHeader(wav), true);

  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  assert.equal(view.getUint32(4, true), 136);
  assert.equal(view.getUint32(24, true), 24000);
  assert.equal(view.getUint32(40, true), 100);

  // Calling wrapPcmToWav again on an already valid WAV returns it unchanged
  const doubleWrapped = wrapPcmToWav(wav, 24000, 1, 16);
  assert.equal(doubleWrapped.length, 144);
});

test('parseSpreadsheetId extracts ID from full URLs and bare IDs', () => {
  const id = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';
  assert.equal(
    parseSpreadsheetId(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=0`),
    id
  );
  assert.equal(parseSpreadsheetId(id), id);
  assert.equal(parseSpreadsheetId('not-a-valid-sheet'), null);
  assert.equal(parseSpreadsheetId(''), null);
});
