// These tests check the Markdown rendering: heading ids, mermaid blocks, code and tables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, slugger } from '../lib/markdown.mjs';

const FENCE = '\u0060\u0060\u0060';

test('heading ids follow the GitHub rule, so the anchors of the Markdown keep working', () => {
  const slug = slugger();
  assert.equal(slug('Project Title & Badges'), 'project-title--badges');
  assert.equal(slug('SOLID Principles'), 'solid-principles');
  assert.equal(slug('Singleton (single-scope injection)'), 'singleton-single-scope-injection');
  assert.equal(slug('Demo / Screenshots'), 'demo--screenshots');
  assert.equal(slug('Génération 2.0 — «fast»'), 'génération-20--fast');
  assert.equal(slug('Architecture'), 'architecture');
  assert.equal(slug('Architecture'), 'architecture-1');
  assert.equal(slug('Architecture'), 'architecture-2');
});

test('a page gives its title, its headings with ids, and the count of mermaid blocks', () => {
  const page = renderMarkdown('# The **API**\n\n## Use \u0060x\u0060 & y\n\n### Sub\n\n## Use \u0060x\u0060 & y\n');
  assert.equal(page.title, 'The API');
  assert.deepEqual(page.headings, [
    { depth: 1, id: 'the-api', text: 'The API' },
    { depth: 2, id: 'use-x--y', text: 'Use x & y' },
    { depth: 3, id: 'sub', text: 'Sub' },
    { depth: 2, id: 'use-x--y-1', text: 'Use x & y' },
  ]);
  assert.match(page.html, /<h2 id="use-x--y">Use <code>x<\/code> &amp; y<\/h2>/);
  assert.equal(page.mermaid, 0);
});

test('a mermaid block is marked for drawing and keeps its escaped source', () => {
  const page = renderMarkdown(FENCE + 'mermaid\nflowchart LR\n  A["a<br/>b"] --> B\n' + FENCE + '\n\n' + FENCE + 'Mermaid\ngraph TD\n' + FENCE + '\n');
  assert.equal(page.mermaid, 2);
  assert.match(page.html, /<pre class="mermaid">flowchart LR\n {2}A\[&quot;a&lt;br\/&gt;b&quot;\] --&gt; B<\/pre>/);
  assert.equal(page.html.match(/class="diagram"/g).length, 2);
});

test('another code block is plain, escaped and labelled with its language', () => {
  const page = renderMarkdown(FENCE + 'ts\nconst a = "<b>" && 1;\n' + FENCE + '\n\n' + FENCE + '\nplain\n' + FENCE + '\n');
  assert.match(page.html, /<pre class="code" data-lang="ts"><code>const a = &quot;&lt;b&gt;&quot; &amp;&amp; 1;<\/code><\/pre>/);
  assert.match(page.html, /<pre class="code"><code>plain<\/code><\/pre>/);
  assert.equal(page.mermaid, 0);
});

test('a table sits in a labelled region that scrolls on a narrow screen', () => {
  const page = renderMarkdown('| a | b |\n|---|---|\n| 1 | 2 |\n');
  assert.match(page.html, /^<div class="table-wrap" role="region" tabindex="0" aria-label="Table: a, b"><table>/);
});

test('a page with no H1 takes no title', () => {
  assert.equal(renderMarkdown('Text only.\n').title, null);
});
