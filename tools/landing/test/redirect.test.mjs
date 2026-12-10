// These tests check the rule that sends an old address of the class diagram page to diagram/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagramTarget } from '../src/redirect.mjs';

// The ids of the landing page. The build reads them from the page.
const ANCHORS = ['top', 'games', 'screens', 'built', 'docs'];

test('a hash that names a repository and a scenario goes to diagram/', () => {
  assert.equal(diagramTarget('#api~database-engine', '', ANCHORS), 'diagram/#api~database-engine');
});

test('every hash form of the class page goes to diagram/', () => {
  assert.equal(diagramTarget('#app', '', ANCHORS), 'diagram/#app');
  assert.equal(diagramTarget('#api-PlayerProgress', '', ANCHORS), 'diagram/#api-PlayerProgress');
  assert.equal(diagramTarget('#app-GameEngine~fifth-variant', '', ANCHORS), 'diagram/#app-GameEngine~fifth-variant');
  // A bare type name opens the first repository, as older links do.
  assert.equal(diagramTarget('#GameEngine', '', ANCHORS), 'diagram/#GameEngine');
});

test('the redirect keeps the query in front of the hash', () => {
  assert.equal(diagramTarget('#api~database-engine', '?from=readme', ANCHORS), 'diagram/?from=readme#api~database-engine');
});

test('no hash gives no redirect', () => {
  assert.equal(diagramTarget('', '', ANCHORS), null);
  assert.equal(diagramTarget('#', '', ANCHORS), null);
  assert.equal(diagramTarget(undefined, undefined, ANCHORS), null);
});

test('a query with no hash gives no redirect, because the class page reads no query', () => {
  assert.equal(diagramTarget('', '?from=readme', ANCHORS), null);
});

test('a landing anchor gives no redirect', () => {
  assert.equal(diagramTarget('#games', '', ANCHORS), null);
  assert.equal(diagramTarget('#top', '?x=1', ANCHORS), null);
});

test('a hash that the class page does not read gives no redirect', () => {
  assert.equal(diagramTarget('#not%20a%20type', '', ANCHORS), null);
  assert.equal(diagramTarget('#api~Upper', '', ANCHORS), null);
  assert.equal(diagramTarget('#api-Player-Progress', '', ANCHORS), null);
});

test('the function needs nothing outside its own body, so the build can inline its source', () => {
  const copy = new Function('return (' + diagramTarget.toString() + ');')();
  assert.equal(copy('#api~database-engine', '', ANCHORS), 'diagram/#api~database-engine');
  assert.equal(copy('#games', '', ANCHORS), null);
});
