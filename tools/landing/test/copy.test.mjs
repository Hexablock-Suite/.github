// These tests check the copy of the landing page: one structure holds every text in English and in Spanish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COPY, copyGaps } from '../src/copy.mjs';

test('the copy holds English first, then Spanish', () => {
  assert.deepEqual(Object.keys(COPY), ['en', 'es']);
});

test('both languages hold the same keys, and no text is empty', () => {
  assert.deepEqual(copyGaps(COPY), []);
});

test('copyGaps names each key that one language misses, and each empty text', () => {
  const copy = { en: { a: 'A', b: 'B' }, es: { a: 'A', c: ' ' } };
  assert.deepEqual(copyGaps(copy), ['en misses c', 'es misses b', 'es has an empty c']);
  assert.deepEqual(copyGaps({ en: { a: 'A' }, es: { a: 7 } }), ['es has an empty a']);
});
