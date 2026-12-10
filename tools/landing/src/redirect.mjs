// redirect.mjs holds the rule that keeps the old addresses of the class diagram page alive.
// The class diagram page lived at the site root. It now lives at diagram/.
// Docs and READMEs still link /.github/#api~<id>, /.github/#app-<Type> and bare type names.
// build.mjs inlines the source of diagramTarget at the top of the landing page, so the function uses nothing outside its body.

// diagramTarget gives the relative address of the class diagram page for an old address, or null.
// hash and search are location.hash and location.search. anchors holds the ids of the landing page.
// The class page reads only the hash (page/src/app.js, readHash): #<repo>, #<repo>-<Type>, #<repo>~<scenario>, #<repo>-<Type>~<scenario> and a bare #<Type>.
// It reads no query, so a query with no hash stays on the landing page. A redirected address keeps its query.
export function diagramTarget(hash, search, anchors) {
  const h = String(hash || '').replace(/^#/, '');
  if (!h || anchors.indexOf(h) !== -1) return null;
  const classPage = /^[a-z0-9]+(?:-[A-Za-z0-9]+)?(?:~[a-z0-9-]+)?$/.test(h) || /^[A-Za-z0-9]+$/.test(h);
  return classPage ? 'diagram/' + String(search || '') + '#' + h : null;
}
