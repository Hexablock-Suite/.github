// Helpers that write tiny repositories and sites into a fresh temp directory.
// Each test removes its own temp directory in teardown.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from '../build.mjs';

// A valid PNG of 1 x 1 pixel. Its header gives the size.
export const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010806000000' + '1f15c4890000000d4944415478da63f8cfc0f01f0005000201a1d5f4e70000000049454e44ae426082',
  'hex',
);

// scratch makes a fresh temp directory and gives its path and a function that removes it.
export function scratch(t) {
  const dir = mkdtempSync(path.join(process.env.TMPDIR || tmpdir(), 'docs-site-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// writeTree writes each file of a map. A value that starts with "->" makes a symbolic link to the rest of the value.
export function writeTree(root, files) {
  for (const [rel, body] of Object.entries(files)) {
    const file = path.join(root, rel);
    mkdirSync(path.dirname(file), { recursive: true });
    if (typeof body === 'string' && body.startsWith('->')) symlinkSync(body.slice(2), file);
    else writeFileSync(file, body);
  }
  return root;
}

// buildDocs writes each repository of a map { name: files } and builds their docs site.
// It gives the output folder, the counts of the build and a function that reads one output file.
export async function buildDocs(t, trees, options = {}) {
  const dir = scratch(t);
  const out = path.join(dir, 'site', 'docs');
  const repos = Object.entries(trees).map(([name, files]) => ({ name, dir: writeTree(path.join(dir, name), files) }));
  const stats = await build({ repos, out, ...options });
  return { out, stats, read: (rel) => readFileSync(path.join(out, rel), 'utf8') };
}

// The secret values that no output file may hold.
export const SECRETS = ['root-secret-value', 'docs-secret-value', 'linked-secret-value'];

// tinyApi gives the files of a tiny API repository.
// Its README links to pages, to source files, to a folder, to a file outside the repository and to the site.
export function tinyApi() {
  const fence = '\u0060\u0060\u0060';
  return {
    '.env': 'SECRET=root-secret-value\n',
    'AGENTS.md': '# Agents\n',
    'src/main.ts': 'export {};\n',
    'test/main.spec.ts': 'export {};\n',
    'README.md': [
      '<img src="docs/assets/banner.svg" alt="Tiny API banner" width="100%">',
      '',
      '# Tiny API',
      '',
      '## Project Title & Badges',
      '',
      'Tiny backend for the tests.',
      '',
      '## Architecture',
      '',
      'Read [the rings](docs/architecture/layers.md#the-rings), [the deploy](docs/DEPLOY.md), [main](src/main.ts#L1),',
      '[the tests](test/), [the agents](AGENTS.md), [the env](../.env) and [the site](https://hexablock-suite.github.io/.github/diagram/#api~User).',
      '',
      fence + 'mermaid',
      'flowchart LR',
      '  A["a <b>"] --> B',
      fence,
      '',
      fence + 'ts',
      'const x = "<b>";',
      fence,
      '',
      '| a | b |',
      '|---|---|',
      '| 1 | 2 |',
      '',
      '## Architecture',
      '',
      'The second section with the same name.',
      '',
    ].join('\n'),
    'docs/README.md': '# Docs\n\n- [Layers](architecture/layers.md)\n- [Deploy](DEPLOY.md)\n',
    'docs/DEPLOY.md': '# Deploy\n\nBack to [the README](../README.md#architecture).\n',
    'docs/EXTENSIBILITY.md': '# Extending the API\n\nText.\n',
    'docs/.env': 'SECRET=docs-secret-value\n',
    'docs/.hidden/note.md': '# Hidden\n\nlinked-secret-value\n',
    'docs/leak.md': '->../.env',
    'docs/unused.png': PNG,
    'docs/assets/banner.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>',
    'docs/architecture/classes.drawio': '<mxfile/>',
    'docs/architecture/layers.md': [
      '# Layers',
      '',
      '## The rings',
      '',
      '![The rings](layers/views/rings.png)',
      '',
      '[The view](layers/views/rings.html), [back](../../README.md#architecture), [the docs env](../.env), [the model](classes.drawio).',
      '',
    ].join('\n'),
    'docs/architecture/layers/views/rings.png': PNG,
    'docs/architecture/layers/views/rings.html': '<!doctype html><title>Rings</title><img src="rings.png" alt="Rings">',
  };
}

// tinyApp gives the files of a tiny app repository with the review demo and a nested README.
export function tinyApp() {
  return {
    'README.md': '# Tiny App\n\n![badge](https://img.shields.io/badge/x-y-blue)\n\nMobile client for the tests.\n\n## Generic Engine\n\nSee [the web build](docs/web/README.md#the-screenshots).\n\n## Design Patterns\n\nText.\n',
    'docs/REVIEW-DEMO.md': '# Review demo\n\nText.\n',
    'docs/web/README.md': '# The web build\n\n## The screenshots\n\n![Home](screenshots/home.png)\n',
    'docs/web/screenshots/home.png': PNG,
  };
}
