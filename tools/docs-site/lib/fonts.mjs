// Finds the reading face of the long text, Source Sans 3 variable, in its npm package.
// The site takes only the latin and latin-ext files, upright and italic. The package gives each file its unicode-range.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// packageDir gives the folder of an installed package.
export const packageDir = (name) => path.dirname(createRequire(import.meta.url).resolve(name + '/package.json'));

const SOURCE = packageDir('@fontsource-variable/source-sans-3');
const YOUNG = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'drawio-clases', 'fonts');

const faces = ['wght.css', 'wght-italic.css'].flatMap((f) =>
  readFileSync(path.join(SOURCE, f), 'utf8').match(/@font-face \{[^}]*source-sans-3-latin(?:-ext)?-wght[^}]*\}/g) ?? []);
if (faces.length !== 4) throw new Error(`the package of the reading face gives ${faces.length} latin faces, not 4`);

// READING_CSS gives the @font-face rules of the reading face, with the addresses that the site uses.
export const READING_CSS = faces.join('\n').replaceAll('./files/', 'fonts/') + '\n';

// FONT_FILES maps each file of assets/fonts/ to its source.
export const FONT_FILES = new Map([
  ['YoungSerif-Regular.ttf', path.join(YOUNG, 'YoungSerif-Regular.ttf')],
  ['OFL.txt', path.join(YOUNG, 'OFL.txt')],
  ['SourceSans3-LICENSE.txt', path.join(SOURCE, 'LICENSE')],
  ...faces.map((f) => f.match(/source-sans-3-[\w-]+\.woff2/)[0]).map((f) => [f, path.join(SOURCE, 'files', f)]),
]);
