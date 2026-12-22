// A22.1: the stylesheet compiled by the Tailwind version of the editor. `@theme inline` must bind a utility to the
// theme variable (so that data-theme on any element switches it) and `dark:` must follow the Gece theme.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const packageDir = fileURLToPath(new URL('..', import.meta.url));
const workDir = resolve(packageDir, '.turbo', 'tailwind-probe');
const require = createRequire(new URL('../package.json', import.meta.url));

const manifest = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as {
    devDependencies: Record<string, string>;
  };

let css = '';

beforeAll(() => {
  mkdirSync(workDir, { recursive: true });
  writeFileSync(
    resolve(workDir, 'input.css'),
    `@import 'tailwindcss' source(none);
@import '../../dist/tailwind.css';
@source inline("bg-yuzey bg-yuzey/20 text-metin dark:text-baglanti rounded-md font-literata text-govde text-base");
`,
    'utf8',
  );
  const cliPackage = require.resolve('@tailwindcss/cli/package.json');
  const { bin } = JSON.parse(readFileSync(cliPackage, 'utf8')) as { bin: Record<string, string> };
  execFileSync(
    process.execPath,
    [resolve(dirname(cliPackage), bin.tailwindcss!), '-i', 'input.css', '-o', 'output.css'],
    { cwd: workDir, stdio: 'pipe' },
  );
  css = readFileSync(resolve(workDir, 'output.css'), 'utf8');
}, 60_000);

afterAll(() => rmSync(workDir, { recursive: true, force: true }));

const rule = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  expect(start).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf('\n  }', start));
};

describe('tailwind.css with Tailwind 4', () => {
  it('is checked with the version the editor builds with', () => {
    const own = manifest('../package.json').devDependencies;
    const editor = manifest('../../../apps/editor/package.json').devDependencies;
    expect(own.tailwindcss).toBe(editor.tailwindcss);
    expect(own['@tailwindcss/cli']).toBe(editor.tailwindcss);
  });

  it('binds utilities to the theme variable, with alpha', () => {
    expect(rule('.bg-yuzey')).toContain('background-color: var(--mt-yuzey)');
    expect(css).toContain('color-mix(in oklab, var(--mt-yuzey) 20%, transparent)');
    expect(rule('.text-metin')).toContain('color: var(--mt-metin)');
    expect(css).toContain("font-family: 'Literata', serif");
  });

  it('carries the interface type scale', () => {
    for (const name of ['.text-govde', '.text-base']) {
      expect(rule(name)).toContain('font-size: 17px');
      expect(rule(name)).toContain('line-height');
    }
  });

  it('switches dark: with data-theme="gece", not with the system', () => {
    expect(css).toContain(':where([data-theme="gece"], [data-theme="gece"] *)');
    expect(css).not.toContain('prefers-color-scheme');
  });

  it('keeps a variable block for each theme', () => {
    for (const theme of ['kagit', 'ahar', 'gece']) expect(css).toContain(`[data-theme="${theme}"]`);
  });
});
