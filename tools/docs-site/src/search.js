// The search dialog of the docs pages. The index loads when the dialog opens for the first time, never with the page.
// The results are text nodes: no text of the index or of the query becomes HTML.
import { parts, prepare, search, snippet, wordsOf } from './rank.js';

const CAP = 30;
const button = document.querySelector('.search-button');
const dialog = document.getElementById('search');
const form = dialog.querySelector('form');
const input = dialog.querySelector('input');
const status = dialog.querySelector('.search-status');
const list = dialog.querySelector('.search-results');

// load reads the index once. After a failure, the next call tries again.
let index = null;
function load() {
  index ??= fetch(new URL('search-index.json', import.meta.url)).then((r) => {
    if (!r.ok) throw new Error(`the search index answered ${r.status}`);
    return r.json();
  }).then(prepare).catch((err) => {
    index = null;
    throw err;
  });
  return index;
}

// line gives one element of a result. Each match of the query sits in a mark.
function line(cls, text, words) {
  const el = document.createElement('span');
  el.className = cls;
  for (const [piece, hit] of parts(text, words)) {
    if (!hit) { el.append(piece); continue; }
    const mark = document.createElement('mark');
    mark.textContent = piece;
    el.append(mark);
  }
  return el;
}

// item gives one result: the section, its page and repository, and the text around the match.
function item(entry, words) {
  const a = document.createElement('a');
  a.href = new URL('../' + entry.url, import.meta.url).href;
  a.append(line('result-title', entry.heading, words));
  const where = line('result-where', entry.heading === entry.page ? '' : entry.page + ' · ', words);
  where.append(entry.repo);
  a.append(where);
  if (entry.text) a.append(line('result-text', snippet(entry.text, words), words));
  const li = document.createElement('li');
  li.append(a);
  return li;
}

// run searches for the text of the field and shows the results. A newer run replaces an older one.
let turn = 0;
async function run() {
  const mine = ++turn;
  const query = input.value.trim();
  let entries;
  if (!index) {
    list.replaceChildren();
    status.textContent = 'Loading the search index…';
  }
  try {
    entries = await load();
  } catch {
    if (mine === turn) status.textContent = 'The search index did not load. Check your connection, then press Enter to try again.';
    return;
  }
  if (mine !== turn) return;
  const { total, results } = search(entries, query, CAP);
  list.replaceChildren(...results.map((entry) => item(entry, wordsOf(query))));
  list.scrollTop = 0;
  if (!query) status.textContent = 'Type one or more words. Every word must match.';
  else if (!total) status.textContent = `No results for “${query}”. Try fewer words or a shorter word.`;
  else if (total > CAP) status.textContent = `The first ${CAP} of ${total} results. Add a word to narrow them.`;
  else status.textContent = total === 1 ? '1 result' : `${total} results`;
}

// open shows the dialog. The browser gives the focus back to the element that had it when the dialog closes.
function open() {
  if (dialog.open) return;
  dialog.showModal();
  input.focus();
  input.select();
  run();
}

button.addEventListener('click', () => {
  button.focus();
  open();
});

document.addEventListener('keydown', (e) => {
  const field = e.target.closest?.('input, textarea, select, [contenteditable]');
  const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !field && !dialog.open;
  const chord = e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
  if (!slash && !chord) return;
  e.preventDefault();
  open();
});

// A short wait keeps a screen reader from a count for each letter.
let timer;
input.addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(run, 120);
});

// Enter in the field opens the first result. After a failed load it only tries again.
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearTimeout(timer);
  const failed = !index;
  await run();
  if (!failed) list.querySelector('a')?.click();
});

// The arrow keys move the focus between the field and the results, so Enter follows the result as a link.
dialog.addEventListener('keydown', (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return;
  const stops = [input, ...list.querySelectorAll('a')];
  const next = stops[stops.indexOf(document.activeElement) + step];
  if (!next) return;
  e.preventDefault();
  next.focus();
});

dialog.querySelector('.search-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => {
  // A click on the dialog element itself is a click on its backdrop, because its content fills it.
  if (e.target === dialog) dialog.close();
  // A result can lead to a section of this page, so the dialog closes. A click for a new tab keeps it.
  if (e.target.closest('.search-results a') && !e.ctrlKey && !e.metaKey && !e.shiftKey) dialog.close();
});
