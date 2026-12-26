import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseStoryLines,
  estimateTotalDurationSeconds,
  formatDuration,
  sanitizeFilename,
  isDialogueLine,
  buildSingleTakeStyleHint,
  formatBengaliNumber,
} from './storyParser';

test('parseStoryLines splits Bengali story and detects dialogue quotes', () => {
  const sample = `বিয়ের আসরে এক ভিখারিকে গলা ধাক্কা দেওয়া হলো।

"এই বালা কে আনল?"
তারপর কনের বাবা যা করলেন, কেউ ভাবেনি।`;

  const lines = parseStoryLines(sample, 'slow');
  assert.equal(lines.length, 3);
  assert.equal(lines[0].kind, 'narration');
  assert.equal(lines[1].kind, 'dialogue');
  assert.equal(lines[2].kind, 'narration');
  assert.ok(lines[0].wordCount > 0);
  assert.ok(lines[1].estimatedSeconds >= 1.2);
});

test('isDialogueLine handles straight and curly quotes', () => {
  assert.equal(isDialogueLine('"আমারে মাফ কইরা দেন, ভাই!"'), true);
  assert.equal(isDialogueLine('“এই বুড়ারে বাইর না করলে বিয়া হইব না!”'), true);
  assert.equal(isDialogueLine('বালার ভেতরে লেখা কনের নাম!'), false);
});

test('estimateTotalDurationSeconds includes pauses strictly between lines', () => {
  const lines = parseStoryLines('এক দুই\nতিন চার\nপাঁচ ছয়', 'slow');
  const sumLines = lines.reduce((acc, l) => acc + l.estimatedSeconds, 0);
  const total = estimateTotalDurationSeconds(lines, 1.0);
  assert.equal(total, Math.round((sumLines + 2.0) * 10) / 10);
  assert.equal(estimateTotalDurationSeconds([], 1.0), 0);
});

test('formatDuration pads minutes and seconds accurately', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(42), '00:42');
  assert.equal(formatDuration(125.4), '02:05');
});

test('sanitizeFilename removes unsafe characters and keeps Bengali titles', () => {
  assert.equal(
    sanitizeFilename('বিয়ের আসরে ভিখারি? / পর্ব:১'),
    'বিয়ের-আসরে-ভিখারি-পর্ব১.wav'
  );
  assert.equal(sanitizeFilename('   '), 'golpokothok-story.wav');
});

test('buildSingleTakeStyleHint embeds pause target and rural tone instruction', () => {
  const hint = buildSingleTakeStyleHint({
    stylePrompt: 'গ্রামের গল্প বলার ভঙ্গিতে পড়ো।',
    pauseSeconds: 1.2,
    pace: 'dramatic',
  });
  assert.match(hint, /1\.2 seconds/);
  assert.match(hint, /গ্রামের গল্প বলার ভঙ্গিতে/);
  assert.match(hint, /rural Bangladeshi/);
});

test('formatBengaliNumber converts ASCII digits to Bengali digits', () => {
  assert.equal(formatBengaliNumber(10), '১০');
  assert.equal(formatBengaliNumber('24 kHz'), '২৪ kHz');
});
