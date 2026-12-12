// focus.mjs gives the build and the tests the layout of the focus view.
// The layout comes from src/focus.js, the same file that the page runs.
import { readFileSync } from 'node:fs';

export const FOCUS_RULES = readFileSync(new URL('src/focus.js', import.meta.url), 'utf8');

// focusRules runs focus.js in its own scope and gives its functions.
export const { focusLayout, focusOrder, focusZoom } = new Function(FOCUS_RULES + '\nreturn { focusLayout, focusOrder, focusZoom };')();
