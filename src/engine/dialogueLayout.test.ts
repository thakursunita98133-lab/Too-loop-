import assert from 'node:assert/strict';
import test from 'node:test';
import {
  estimateMinimumDialogueDuration,
  selectDialoguePage,
} from './dialogueLayout.ts';

test('selectDialoguePage keeps short dialogue on a single page without truncation', () => {
  const lines = ['Namaste dosto!', 'Aaj hum jungle jayenge.'];
  const page = selectDialoguePage(lines, 3, 0.5);
  assert.deepEqual(page.lines, lines);
  assert.equal(page.pageIndex, 0);
  assert.equal(page.totalPages, 1);
});

test('selectDialoguePage preserves 100% of long dialogue lines across pages without dropping words', () => {
  const lines = [
    'Line 1: Ek samay ki baat hai',
    'Line 2: Ek sundar gaon mein Raju rehta tha',
    'Line 3: Uski dost Chinki bahut hoshiyar thi',
    'Line 4: Dono ko ek jaadui naksha mila',
    'Line 5: Aur unhone sher Sheru ke saath',
    'Line 6: Pura jungle ghoom liya!',
  ];

  const startPage = selectDialoguePage(lines, 3, 0.1);
  const endPage = selectDialoguePage(lines, 3, 0.9);

  assert.equal(startPage.totalPages, 2);
  assert.equal(startPage.pageIndex, 0);
  assert.deepEqual(startPage.lines, lines.slice(0, 3));

  assert.equal(endPage.totalPages, 2);
  assert.equal(endPage.pageIndex, 1);
  assert.deepEqual(endPage.lines, lines.slice(3, 6));

  // Verify every single line appears across pages (zero truncation)
  assert.deepEqual([...startPage.lines, ...endPage.lines], lines);
});

test('estimateMinimumDialogueDuration ensures enough seconds for both long text and recorded/AI audio', () => {
  const audioDur = estimateMinimumDialogueDuration('Short text', 7.4);
  assert.equal(audioDur, 8.5); // 7.4 + 0.65 = 8.05 -> rounded up to 8.5s

  const longText = Array.from({ length: 22 }, (_, i) => `word${i}`).join(' ');
  const textDur = estimateMinimumDialogueDuration(longText);
  assert.ok(textDur >= 11, `Expected >= 11s for 22 words, got ${textDur}`);
});
