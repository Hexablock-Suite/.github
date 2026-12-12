// The ranking of the search, with no DOM, so node --test and the browser load the same file.
// Every word of the query must match a section. Case and diacritics do not matter.

// fold gives the text in lowercase with no diacritics.
const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// wordsOf gives the folded words of a query.
export const wordsOf = (query) => [...new Set(fold(query).split(/\s+/).filter(Boolean))];

// prepare adds the folded text of each field to each entry of the index, once for all queries.
export function prepare(entries) {
  return entries.map((e) => ({ ...e, keys: { heading: fold(e.heading), page: fold(e.page), body: fold(e.repo + ' ' + e.text) } }));
}

// hit gives 0 for no match, 1 for a match inside a word and 1.5 for a match at the start of a word.
function hit(key, word) {
  if (!key.includes(word)) return 0;
  return key.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(word)) ? 1.5 : 1;
}

// score gives the rank of one entry, or 0 when a word has no match.
// The weights keep each match in a heading above a match in a page title, and that one above any match in the body.
function score({ keys }, words, phrase) {
  let sum = 0;
  for (const word of words) {
    const best = Math.max(8 * hit(keys.heading, word), 4 * hit(keys.page, word), keys.body.includes(word) ? 1 : 0);
    if (!best) return 0;
    sum += best;
  }
  if (keys.heading === phrase) sum += 4;
  return sum + (keys.body.includes(phrase) ? 0.5 : 0);
}

// search gives the best entries for a query, at most cap of them, and the count of all the matches.
// A generated page comes after every page that a person writes, because its text is a list of names.
export function search(entries, query, cap = 30) {
  const words = wordsOf(query);
  if (!words.length) return { total: 0, results: [] };
  const phrase = words.join(' ');
  const found = entries.map((entry) => ({ entry, rank: score(entry, words, phrase) })).filter((f) => f.rank)
    .sort((a, b) => Boolean(a.entry.generated) - Boolean(b.entry.generated) || b.rank - a.rank);
  return { total: found.length, results: found.slice(0, cap).map((f) => f.entry) };
}

// snippet gives the piece of a text around its first match, cut at spaces. A text with no match gives its start.
export function snippet(text, words, size = 180) {
  const key = fold(text);
  const hits = words.map((w) => key.indexOf(w)).filter((i) => i >= 0);
  const first = hits.length ? Math.min(...hits) : 0;
  let start = first > 60 ? text.indexOf(' ', first - 60) + 1 : 0;
  if (start > first) start = first;
  const end = start + size;
  const cut = text.slice(start, end);
  return (start ? '… ' : '') + (end < text.length ? cut.replace(/\s+\S*$/, '') + ' …' : cut);
}

// parts cuts a text into [piece, true or false] pairs. True marks a match of a word.
export function parts(text, words) {
  // at gives the place in the text of each character of the folded text. The two can differ in length.
  const at = [];
  let key = '';
  let i = 0;
  for (const ch of text) {
    const folded = fold(ch);
    for (let n = 0; n < folded.length; n++) at.push(i);
    key += folded;
    i += ch.length;
  }
  at.push(text.length);
  const marked = new Array(text.length).fill(false);
  for (const word of words) {
    for (let p = key.indexOf(word); p >= 0; p = key.indexOf(word, p + word.length)) marked.fill(true, at[p], at[p + word.length]);
  }
  const out = [];
  for (let n = 0; n < text.length; n++) {
    if (out.length && out.at(-1)[1] === marked[n]) out.at(-1)[0] += text[n];
    else out.push([text[n], marked[n]]);
  }
  return out;
}
