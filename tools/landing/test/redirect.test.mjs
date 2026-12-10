// These tests check the rule that sends an old address of the class diagram page to diagram/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagramTarget } from '../src/redirect.mjs';

// The ids of the landing page. The build reads them from the page.
const ANCHORS = ['top', 'games', 'screens', 'built', 'docs'];
// The repository keys of the class page. The build passes the same keys.
const REPOS = ['api', 'app'];

test('a hash that names a repository and a scenario goes to diagram/', () => {
  assert.equal(diagramTarget('#api~database-engine', '', ANCHORS, REPOS), 'diagram/#api~database-engine');
});

test('every hash form of the class page goes to diagram/', () => {
  assert.equal(diagramTarget('#app', '', ANCHORS, REPOS), 'diagram/#app');
  assert.equal(diagramTarget('#api-PlayerProgress', '', ANCHORS, REPOS), 'diagram/#api-PlayerProgress');
  assert.equal(diagramTarget('#app-GameEngine~fifth-variant', '', ANCHORS, REPOS), 'diagram/#app-GameEngine~fifth-variant');
  // A bare type name opens the first repository, as older links do.
  assert.equal(diagramTarget('#GameEngine', '', ANCHORS, REPOS), 'diagram/#GameEngine');
});

test('the redirect keeps the query in front of the hash', () => {
  assert.equal(diagramTarget('#api~database-engine', '?from=readme', ANCHORS, REPOS), 'diagram/?from=readme#api~database-engine');
});

test('no hash gives no redirect', () => {
  assert.equal(diagramTarget('', '', ANCHORS, REPOS), null);
  assert.equal(diagramTarget('#', '', ANCHORS, REPOS), null);
  assert.equal(diagramTarget(undefined, undefined, ANCHORS, REPOS), null);
});

test('a query with no hash gives no redirect, because the class page reads no query', () => {
  assert.equal(diagramTarget('', '?from=readme', ANCHORS, REPOS), null);
});

test('a landing anchor gives no redirect', () => {
  assert.equal(diagramTarget('#games', '', ANCHORS, REPOS), null);
  assert.equal(diagramTarget('#top', '?x=1', ANCHORS, REPOS), null);
});

test('a hash that the class page does not read gives no redirect', () => {
  assert.equal(diagramTarget('#not%20a%20type', '', ANCHORS, REPOS), null);
  assert.equal(diagramTarget('#api~Upper', '', ANCHORS, REPOS), null);
  assert.equal(diagramTarget('#api-Player-Progress', '', ANCHORS, REPOS), null);
});

test('only the repository keys of the class page take the <repo>-<Type> and <repo>~<id> forms', () => {
  assert.equal(diagramTarget('#docs-site', '', ANCHORS, REPOS), null);
  assert.equal(diagramTarget('#foo~x', '', ANCHORS, REPOS), null);
  assert.equal(diagramTarget('#foo-Bar', '', ANCHORS, REPOS), null);
  assert.equal(diagramTarget('#api-GameEngine', '', ANCHORS, REPOS), 'diagram/#api-GameEngine');
  // A bare name is the bare type form of the class page, unless it is a landing id.
  assert.equal(diagramTarget('#foo', '', ANCHORS, REPOS), 'diagram/#foo');
  assert.equal(diagramTarget('#docs', '', ANCHORS, REPOS), null);
});

test('the function needs nothing outside its own body, so the build can inline its source', () => {
  const copy = new Function('return (' + diagramTarget.toString() + ');')();
  assert.equal(copy('#api~database-engine', '', ANCHORS, REPOS), 'diagram/#api~database-engine');
  assert.equal(copy('#games', '', ANCHORS, REPOS), null);
});
