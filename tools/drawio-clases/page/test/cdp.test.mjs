// cdp.test.mjs checks that a call to the browser never hangs: a script that never ends gives an error at its deadline.
// The test needs a headless Chromium, so it skips on a machine with no Chromium.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launch } from '../cdp.mjs';

const skip = findChrome() ? false : 'no Chromium on this machine';

test('#25: eval ends with an error that names the call when the script does not end in time, and the browser still answers after it', { skip, timeout: 60000 }, async () => {
  const browser = await launch();
  try {
    const page = await browser.page();
    await assert.rejects(page.eval('new Promise(() => {})', 300), /^Error: the browser did not answer Runtime\.evaluate in 300 ms \(script: new Promise\(\(\) => \{\}\)\)$/);
    assert.equal(await page.eval('1 + 1'), 2);
  } finally {
    await browser.close();
  }
});
