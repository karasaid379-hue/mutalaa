// A26: react-native-css-interop 0.2.7 kept every past render of a component with `className` in memory (Hermes keeps
// the whole scope of a closure). patches/ makes that closure in a function of its own; this test fails when the
// installed library does not have the patch. The growth itself was measured on the phone (A26, İ-37).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const library = dirname(require.resolve('react-native-css-interop/package.json'));
const source = readFileSync(
  resolve(library, 'dist', 'runtime', 'native', 'native-interop.js'),
  'utf8',
);

/** The text of a top-level function, up to the `}` in the first column. */
function body(name) {
  const found = new RegExp(`^function ${name}\\([^]*?^}`, 'm').exec(source)?.[0];
  assert.ok(found, `${name} not found in native-interop.js`);
  return found;
}

test('the guard of a render does not keep the renders before it', () => {
  const declarations = body('getDeclarations');
  assert.match(declarations, /guards\.push\(declarationGuard\(/);
  assert.doesNotMatch(declarations, /guards\.push\(\(/);
  assert.doesNotMatch(body('declarationGuard'), /previousState|\bstate\b/);
});
