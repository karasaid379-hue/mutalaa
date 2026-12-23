// The built package (A22.2): the export map resolves with import and require, and the outputs agree with the
// tokens. Needs `pnpm --filter @mutalaa/ui-tokens build` first (turbo.json runs it).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { generate } from '../src/generate';
import { loadSchema, loadTokens } from './load';

const packageDir = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(new URL('../package.json', import.meta.url));
const node = (code: string, ...args: string[]) =>
  execFileSync(process.execPath, [...args, '-e', code], { cwd: packageDir, encoding: 'utf8' });

describe('exports', () => {
  it('gives the CommonJS preset to require()', () => {
    const preset = require('@mutalaa/ui-tokens/nativewind-preset') as {
      theme: { colors: Record<string, string> };
    };
    expect(preset.theme.colors.yuzey).toBe('rgb(var(--yuzey) / <alpha-value>)');
    expect(preset.theme.colors.primary).toBe('rgb(var(--baglanti) / <alpha-value>)');
    expect(preset.theme.colors['chart-1']).toBeUndefined();
    const source = readFileSync(require.resolve('@mutalaa/ui-tokens/nativewind-preset'), 'utf8');
    expect(source).toContain('module.exports = ');
    expect(source).not.toMatch(/^\s*(import|export)\s/m);
  });

  it('gives the tokens to import', () => {
    const out = node(
      "import('@mutalaa/ui-tokens/tokens').then((t) => console.log(t.themeVars.gece['--metin'], '|', t.colors.kagit.metinIkincil))",
    );
    expect(out.trim()).toBe('232 226 212 | #5C5245');
  });

  it('resolves the stylesheet', () => {
    expect(require.resolve('@mutalaa/ui-tokens/tailwind.css')).toMatch(/dist[\\/]tailwind\.css$/);
  });

  it('keeps the build tools out of the compiled entry points', () => {
    for (const file of ['dist/index.js', 'dist/tokens.js']) {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
      expect(source).not.toMatch(/\bfrom ['"]|require\(/);
    }
    const manifest = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    ) as { dependencies?: object };
    expect(manifest.dependencies).toBeUndefined();
  });

  it('holds what the sources say now, not an older build', () => {
    for (const [name, content] of Object.entries(generate(loadTokens(), loadSchema()))) {
      expect(readFileSync(new URL(`../dist/${name}`, import.meta.url), 'utf8')).toBe(content);
    }
  });

  it('is the same in two runs', () => {
    expect(generate(loadTokens(), loadSchema())).toEqual(generate(loadTokens(), loadSchema()));
  });
});
