#!/usr/bin/env node
// d2-site.mjs draws the D2 files of each repository into the class diagram site.
// Usage: node d2-site.mjs <site-dir> <d2-dir>...
// Each <d2-dir> holds the files that d2.mjs wrote for one repository. The name of the folder is the name of the repository.
// The script writes <site-dir>/d2/<repository>/view-<view id>.d2 and view-<view id>.svg, and the index <site-dir>/d2/index.html.
// The program d2 draws each file. D2_BIN names the program. Without D2_BIN the script runs d2 from PATH.
// A file that d2 cannot draw stops the script with exit code 1, and the script then writes no index.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const USAGE = 'usage: node d2-site.mjs <site-dir> <d2-dir>...';
// d2 draws the largest view of the products in less than one second. A longer run is a fault.
const DRAW_TIMEOUT_MS = 120_000;

class InputError extends Error {}

const html = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// draw runs d2 on one file. It gives null, or the reason why d2 drew no file.
function draw(bin, source, target) {
  return new Promise((resolve) => {
    const child = spawn(bin, [source, target], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    let late = false;
    // The timer ends with the run, so it does not keep the script alive after a fault.
    const timer = setTimeout(() => {
      late = true;
      child.kill();
    }, DRAW_TIMEOUT_MS);
    const end = (fault) => {
      clearTimeout(timer);
      resolve(fault);
    };
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', (e) => end({ program: e.code === 'ENOENT' || e.code === 'EACCES', reason: e.message }));
    child.on('close', (status) => {
      if (status === 0) end(null);
      else end({ program: false, reason: late ? 'd2 did not end in ' + DRAW_TIMEOUT_MS / 1000 + ' seconds' : stderr.trim().split('\n')[0] || 'exit code ' + status });
    });
  });
}

// inParallel runs one task for each item, a few at a time, and gives the results in the order of the items.
async function inParallel(items, task) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const k = next;
      next += 1;
      results[k] = await task(items[k]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(items.length, os.availableParallelism()) }, worker));
  return results;
}

function indexPage(repos) {
  const sections = repos.map(
    (r) =>
      '<h2>' +
      html(r.name) +
      '</h2>\n<ul>\n' +
      r.views
        .map((v) => {
          const base = html(r.name) + '/' + encodeURIComponent('view-' + v);
          return '<li><a href="' + base + '.svg">' + html(v) + '</a> (<a href="' + base + '.d2">D2 text</a>)</li>\n';
        })
        .join('') +
      '</ul>\n',
  );
  return (
    '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Class views as D2</title>\n' +
    '<style>body{font:16px/1.5 system-ui,sans-serif;max-width:48rem;margin:2rem auto;padding:0 1rem}li{margin:.2rem 0}</style>\n</head>\n<body>\n' +
    '<h1>Class views as D2</h1>\n<p>The program d2 draws each class view from the D2 text that d2.mjs writes from the class model. <a href="../diagram/">The class diagram page</a> shows the same model.</p>\n' +
    sections.join('') +
    '</body>\n</html>\n'
  );
}

async function main(argv) {
  if (argv.length < 2 || argv.some((a) => a.startsWith('--'))) {
    console.error(USAGE);
    return 2;
  }
  const [siteDir, ...textDirs] = argv;
  const bin = process.env.D2_BIN || 'd2';
  const out = path.join(siteDir, 'd2');
  const repos = textDirs.map((dir) => {
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => /^view-.+\.d2$/.test(n)).sort() : [];
    if (!files.length) throw new InputError(dir + ' holds no D2 file. Run d2.mjs on the model first.');
    return { name: path.basename(path.resolve(dir)), dir, views: files.map((n) => n.slice('view-'.length, -'.d2'.length)) };
  });
  const twice = repos.find((r, k) => repos.findIndex((x) => x.name === r.name) !== k);
  if (twice) throw new InputError('two folders have the name ' + twice.name + '. Give each repository its own folder name.');
  const jobs = repos.flatMap((r) => r.views.map((v) => ({ repo: r, file: 'view-' + v + '.d2' })));
  for (const r of repos) fs.mkdirSync(path.join(out, r.name), { recursive: true });
  const faults = await inParallel(jobs, async (job) => {
    const source = path.join(out, job.repo.name, job.file);
    fs.copyFileSync(path.join(job.repo.dir, job.file), source);
    return draw(bin, source, source.replace(/\.d2$/, '.svg'));
  });
  const failed = faults.findIndex((f) => f !== null);
  if (failed >= 0) {
    const f = faults[failed];
    if (f.program) throw new InputError('cannot run the program ' + bin + '. Set D2_BIN to the program d2, or put d2 on PATH.');
    throw new InputError('d2 cannot draw ' + jobs[failed].repo.name + '/' + jobs[failed].file + ': ' + f.reason);
  }
  fs.writeFileSync(path.join(out, 'index.html'), indexPage(repos));
  console.log(out + ': ' + jobs.length + ' ' + (jobs.length === 1 ? 'drawing' : 'drawings'));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    console.error('error: ' + e.message);
    process.exitCode = 1;
  }
}
