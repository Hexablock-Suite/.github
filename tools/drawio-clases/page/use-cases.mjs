// use-cases.mjs gives the build and the tests the walk to the use cases of the page.
// The walk comes from src/use-cases.js, the same file that the page runs.
import { readFileSync } from 'node:fs';

export const USE_CASE_RULES = readFileSync(new URL('src/use-cases.js', import.meta.url), 'utf8');

// useCaseRules runs use-cases.js in its own scope and gives its functions.
export const { isUseCase, useCaseFlow, useCasePaths } = new Function(USE_CASE_RULES + '\nreturn { isUseCase, useCaseFlow, useCasePaths };')();
