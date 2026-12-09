// Drives a headless Chromium through the DevTools protocol with no extra package.
// Node 24 has a global WebSocket.
// The browser runs in its own process group with a fresh profile in the system temp directory.
// close() stops only that group and then removes the profile, so other browsers on the machine stay alive.
// A browser that does not start is stopped and its profile removed too.
// The browser draws in software (--disable-gpu). GPU raster gives other pixels than software raster, and a machine may or may not start it,
// so with it two runs of one export could differ (Hexablock-Suite/.github#25). Software raster has no limit of GPU memory either (#12, #18).
// Every call to the browser has a deadline, CALL_MS by default: a call that the browser never answers ends with an error that names the call, and never hangs.
// The tests, the maintenance scripts and export.mjs use this file. The build needs no browser.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

// The deadline of a call to the browser, and of the load of a page, in milliseconds.
const CALL_MS = 60000;

// findChrome returns the first browser binary that exists, or null.
// It looks for CHROME_BIN, then for the Playwright browsers, then for a browser on the PATH, in the order of render.mjs.
export function findChrome() {
  const found = [];
  if (process.env.CHROME_BIN) found.push(process.env.CHROME_BIN);
  const pw = path.join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(pw)) {
    const dirs = readdirSync(pw).sort().reverse();
    for (const d of dirs.filter((x) => x.startsWith('chromium_headless_shell-'))) {
      found.push(path.join(pw, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
    }
    for (const d of dirs.filter((x) => x.startsWith('chromium-'))) found.push(path.join(pw, d, 'chrome-linux64', 'chrome'));
  }
  for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
    for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) found.push(path.join(dir, name));
  }
  return found.find((p) => p && existsSync(p)) ?? null;
}

// serve serves the files of one site folder on 127.0.0.1, at a free port, because Chromium allows no fetch from a file URL.
// It serves only the files at the top of the folder. It gives the base address and a close function.
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
export async function serve(dir) {
  const server = createServer((req, res) => {
    const name = req.url.split(/[?#]/)[0].slice(1) || 'index.html';
    const file = path.join(dir, path.basename(name));
    let data;
    try {
      data = readFileSync(file);
    } catch {
      res.writeHead(404); res.end(); return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    base: `http://127.0.0.1:${server.address().port}/`,
    close() { server.closeAllConnections(); server.close(); },
  };
}

export async function launch() {
  const chrome = findChrome();
  if (!chrome) throw new Error('no Chromium found: set CHROME_BIN');
  const profile = mkdtempSync(path.join(tmpdir(), 'drawio-clases-page-profile-'));
  const proc = spawn(chrome, ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--hide-scrollbars', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--font-render-hinting=none', 'about:blank'],
  { detached: true, stdio: ['ignore', 'ignore', 'pipe'] });
  const exited = new Promise((r) => proc.once('exit', r));
  // stop ends the process group of the browser and removes its profile.
  const stop = async () => {
    try { process.kill(-proc.pid, 'SIGTERM'); } catch { /* The group may be gone already. */ }
    await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))]);
    rmSync(profile, { recursive: true, force: true });
  };
  let ws;
  try {
    const wsUrl = await new Promise((res, rej) => {
      let buf = '';
      const t = setTimeout(() => rej(new Error('Chromium did not start')), 20000);
      proc.once('error', (e) => { clearTimeout(t); rej(new Error(`Chromium did not start: ${e.message}`)); });
      proc.once('exit', () => { clearTimeout(t); rej(new Error('Chromium ended before it started')); });
      proc.stderr.on('data', (d) => {
        buf += d;
        const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m) { clearTimeout(t); res(m[1]); }
      });
    });
    ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', () => rej(new Error('the DevTools socket of Chromium did not open')), { once: true });
    });
  } catch (e) {
    await stop();
    throw e;
  }
  let id = 0;
  const waits = new Map();
  const listeners = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && waits.has(msg.id)) {
      const w = waits.get(msg.id); waits.delete(msg.id);
      if (msg.error) w.rej(new Error(msg.error.message)); else w.res(msg.result);
    } else if (msg.method) for (const l of listeners) l(msg);
  });
  const send = (method, params = {}, sessionId, ms = CALL_MS) => new Promise((res, rej) => {
    const n = ++id;
    const timer = setTimeout(() => { waits.delete(n); rej(new Error(`the browser did not answer ${method} in ${ms} ms`)); }, ms);
    waits.set(n, { res: (v) => { clearTimeout(timer); res(v); }, rej: (e) => { clearTimeout(timer); rej(e); } });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });
  return {
    pid: proc.pid,
    async page() {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const s = (m, p, ms) => send(m, p, sessionId, ms);
      const log = [];
      listeners.push((msg) => {
        if (msg.sessionId !== sessionId) return;
        const p = msg.params;
        if (msg.method === 'Runtime.exceptionThrown') log.push('exception: ' + (p.exceptionDetails.exception?.description || p.exceptionDetails.text));
        if (msg.method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning')) log.push(p.type + ': ' + p.args.map((a) => a.value ?? a.description).join(' '));
        if (msg.method === 'Log.entryAdded' && p.entry.level === 'error') log.push('log: ' + p.entry.text + ' ' + (p.entry.url || ''));
        if (msg.method === 'Network.responseReceived' && p.response.status >= 400) log.push('http ' + p.response.status + ' ' + p.response.url);
        if (msg.method === 'Network.loadingFailed' && !p.canceled) log.push('failed ' + p.errorText + ' ' + p.requestId);
      });
      await s('Page.enable'); await s('Runtime.enable'); await s('Log.enable'); await s('Network.enable');
      const waitEvent = (name) => new Promise((r) => {
        const f = (msg) => { if (msg.sessionId === sessionId && msg.method === name) { listeners.splice(listeners.indexOf(f), 1); r(msg.params); } };
        listeners.push(f);
      });
      const page = {
        log, send: s,
        // viewport sets the window size in CSS pixels. scale gives the device pixels for each CSS pixel, so an image has scale times the pixels on each side.
        async viewport(width, height, mobile = false, scale = 1) {
          await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
          await s('Emulation.setTouchEmulationEnabled', { enabled: mobile });
        },
        async scheme(dark) { await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] }); },
        async go(url, ms = CALL_MS) {
          const w = waitEvent('Page.loadEventFired');
          await s('Page.navigate', { url }, ms);
          let timer;
          const late = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`the page ${url} did not finish loading in ${ms} ms`)), ms); });
          try { await Promise.race([w, late]); } finally { clearTimeout(timer); }
        },
        // eval runs a script in the page and gives its value. It ends with an error when the script has not finished in ms milliseconds.
        async eval(expr, ms = CALL_MS) {
          const r = await s('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, ms).catch((e) => {
            throw new Error(`${e.message} (script: ${expr.replace(/\s+/g, ' ').slice(0, 60)})`);
          });
          if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
          return r.result.value;
        },
        async wait(expr, ms = 15000) {
          const t0 = Date.now();
          while (Date.now() - t0 < ms) { if (await page.eval(expr)) return true; await new Promise((r) => setTimeout(r, 50)); }
          throw new Error('timeout: ' + expr);
        },
        sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
        // shot takes a PNG of the window, or of the rectangle clip (x, y, w, h in CSS pixels of the window) when one is given.
        // It writes the PNG to file when a file is given, and always gives its bytes.
        async shot(file, clip) {
          const params = { format: 'png' };
          if (clip) params.clip = { x: clip.x, y: clip.y, width: clip.w, height: clip.h, scale: 1 };
          const { data } = await s('Page.captureScreenshot', params);
          const png = Buffer.from(data, 'base64');
          if (file) writeFileSync(file, png);
          return png;
        },
        async click(x, y) {
          await s('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
          await s('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
          await s('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
        },
        async key(key, code = key, keyCode = 0, text) {
          await s('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: keyCode });
          if (text) await s('Input.dispatchKeyEvent', { type: 'char', text });
          await s('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
        },
        async type(text) { await s('Input.insertText', { text }); },
      };
      return page;
    },
    async close() {
      try { ws.close(); } catch { /* The socket may be closed already. */ }
      await stop();
    },
  };
}
