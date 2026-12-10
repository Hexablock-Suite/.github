// glyphs.test.mjs runs a copy of glyphs.mjs, so the test never writes the glyphs.json of the page.
// The test needs a headless Chromium, so it skips on a machine with no Chromium.
// It keeps its files in a fresh system temp directory.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome } from '../cdp.mjs';

const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const skip = findChrome() ? false : 'no Chromium on this machine';
const scratch = mkdtempSync(path.join(tmpdir(), 'drawio-clases-glyphs-test-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

test('when the web font does not load, glyphs.mjs ends with an error and writes no glyphs.json', { skip }, () => {
  for (const name of ['glyphs.mjs', 'cdp.mjs']) copyFileSync(path.join(DIR, name), path.join(scratch, name));
  // The wrapper sends every request to a port where nothing listens, as a network that is down does.
  const wrapper = path.join(scratch, 'chrome-without-network');
  writeFileSync(wrapper, `#!/bin/sh\nexec "${findChrome()}" --proxy-server=http://127.0.0.1:9 "$@"\n`, { mode: 0o755 });
  const r = spawnSync(process.execPath, [path.join(scratch, 'glyphs.mjs')], { cwd: scratch, encoding: 'utf8', env: { ...process.env, CHROME_BIN: wrapper }, timeout: 120000 });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /the web font did not load/);
  assert.equal(existsSync(path.join(scratch, 'glyphs.json')), false);
});
