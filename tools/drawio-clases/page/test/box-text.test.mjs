// box-text.test.mjs checks how box-text.js reads the label of a use line.
// The test needs no install, because box-text.js is a plain script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxText } from '../text.mjs';

const { isAttr } = boxText;
const use = (label) => ({ kind: 'use', label });

test('isAttr: a use line whose label ends in a multiplicity is an attribute use', () => {
  for (const label of ['games 1', 'history 0..1', 'cells 0..*', 'figure 1..*', 'cells *', 'a 1, b 0..*']) assert.equal(isAttr(use(label)), true, label);
});

test('isAttr: a verb, an operation and an empty label are no attribute use, and a diamond is no use', () => {
  for (const label of ['uses', 'execute()', '«create»', 'find(), lock()', '', null]) assert.equal(isAttr(use(label)), false, String(label));
  assert.equal(isAttr({ kind: 'aggregation', label: 'rules 1' }), false);
});
