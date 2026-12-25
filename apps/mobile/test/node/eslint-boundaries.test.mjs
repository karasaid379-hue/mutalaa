// Tests for eslint.config.mjs (A21.6): the layer limits, the single owners, the color, text and environment bans.
// Sample code is linted with lintText under a virtual file path; nothing is written to disk. Run with:
// node --test test/node/eslint-boundaries.test.mjs (also part of `verify`).
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const eslint = new ESLint({ cwd: projectDir });

/** The restriction tags ('[katman]', '[renk]', ...) that the two restriction rules report for `code`. */
async function tagsOf(file, code) {
  const [result] = await eslint.lintText(code, { filePath: resolve(projectDir, file) });
  assert.equal(result.fatalErrorCount, 0, `${file}: ${result.messages[0]?.message}\n${code}`);
  return result.messages
    .filter(({ ruleId }) => /^no-restricted-(imports|syntax)$/.test(ruleId ?? ''))
    .map(({ message }) => /\[[a-z-]+\]/.exec(message)?.[0] ?? message);
}

async function rejects(tag, file, code) {
  const tags = await tagsOf(file, code);
  assert.ok(tags.includes(tag), `expected ${tag} in ${file}, got [${tags}] for: ${code}`);
}

async function accepts(file, code) {
  const tags = await tagsOf(file, code);
  assert.deepEqual(tags, [], `unexpected ${tags} in ${file} for: ${code}`);
}

const use = (from) => `import { x } from '${from}';\nexport const y = x;\n`;
const jsx = (body) =>
  `import { Text } from 'react-native';\nimport { t } from '@/lib/i18n';\n` +
  `export function A({ n, on }: { n: number; on: boolean }) {\n  return ${body};\n}\n`;

test('lower layers import neither a feature nor a route', async () => {
  for (const file of ['src/lib/a.ts', 'src/lib/ui/A.tsx', 'src/db/a.ts', 'src/packs/a.ts']) {
    await rejects('[katman]', file, use('@/features/reader'));
    await rejects('[katman]', file, use('@/app/index'));
  }
  await rejects('[katman]', 'src/lib/a.ts', use('../features/reader'));
  await rejects('[katman]', 'src/lib/ui/a.ts', use('../../features/reader'));
  await rejects('[katman]', 'src/db/a.ts', use('./../app/_layout'));
  await rejects('[katman]', 'src/lib/a.ts', `export * from '@/features/reader';\n`);
  await rejects('[katman]', 'src/lib/a.ts', `export const y = import('@/features/reader');\n`);
  await rejects('[katman]', 'src/lib/a.ts', `export const y = require('../features/reader');\n`);
  await rejects(
    '[katman]',
    'src/lib/a.ts',
    `export type Y = typeof import('@/features/reader');\n`,
  );
});

test('a feature is imported through its index.ts only', async () => {
  for (const file of ['src/app/a.tsx', 'src/features/search/a.ts', 'src/lib/a.ts']) {
    await rejects('[katman]', file, use('@/features/reader/components/screens'));
  }
  await rejects('[katman]', 'src/app/(tabs)/oku/index.tsx', use('../../../features/reader'));
  await rejects('[katman]', 'src/features/search/index.ts', use('../reader'));
  await rejects('[katman]', 'src/features/search/index.ts', use('..'));
  await rejects('[katman]', 'src/features/search/components/A.tsx', use('../../reader'));
  await rejects('[katman]', 'src/features/search/components/A.tsx', use('../..'));
  await rejects('[katman]', 'src/features/search/a/b/c.ts', use('../../../reader'));
  await rejects('[katman]', 'src/features/search/index.ts', use('./../reader'));
  await rejects('[katman]', 'src/features/search/index.ts', use('./components/../../reader'));
  await rejects('[katman]', 'src/features/search/index.ts', use('@/lib/../features/reader'));
});

test('a feature does not import a route, and nobody reaches a package by path', async () => {
  await rejects('[katman]', 'src/features/search/a.ts', use('@/app/index'));
  await rejects('[katman]', 'src/features/search/a.ts', use('../../app/index'));
  await rejects('[katman]', 'src/lib/a.ts', use('../../../../packages/anchors/src/index'));
});

test('imports that follow the layer direction are allowed', async () => {
  await accepts('src/app/a.ts', use('@/features/reader'));
  await accepts('src/app/a.ts', use('@/features/reader/index'));
  await accepts('src/app/a.ts', use('@/lib/i18n'));
  await accepts('src/app/a.ts', use('@/db/DbGate'));
  await accepts('src/features/search/a.ts', use('@/features/reader'));
  await accepts('src/features/search/a.ts', use('@/lib/telemetry/scrub'));
  await accepts('src/features/search/a.ts', use('./b'));
  await accepts('src/features/search/components/A.tsx', use('../marker'));
  await accepts('src/features/search/a/b/c.ts', use('../../d'));
  await accepts('src/lib/ui/a.ts', use('../i18n'));
  await accepts('src/lib/a.ts', use('@/db/DbGate'));
  await accepts('src/db/a.ts', use('@/packs/b'));
  await accepts('src/features/search/a.ts', use('@mutalaa/search'));
});

test('the network state is read through lib/network only, and never through NetInfo', async () => {
  await rejects('[tek-sahip]', 'src/lib/query.ts', use('expo-network'));
  await rejects('[tek-sahip]', 'src/features/search/a.ts', use('expo-network'));
  await accepts('src/lib/network.ts', use('expo-network'));
  for (const file of ['src/lib/network.ts', 'src/lib/a.ts', 'src/app/a.tsx', 'test/a.test.ts']) {
    await rejects('[ag]', file, use('@react-native-community/netinfo'));
  }
});

test('hex color codes are rejected in source, routes included', async () => {
  for (const color of ['#fff', '#ffff', '#1a2B3c', '#1a2B3c80']) {
    await rejects('[renk]', 'src/lib/a.ts', `export const c = '${color}';\n`);
  }
  await rejects('[renk]', 'src/app/a.tsx', jsx(`<Text className="text-[#fff]">{n}</Text>`));
  await rejects(
    '[renk]',
    'src/features/x/a.ts',
    'export const c = (n: number) => `${n} #000000`;\n',
  );
  await rejects('[renk]', 'app.config.ts', `export const c = '#ffffff';\n`);
  await rejects('[renk]', 'tailwind.config.js', `module.exports = { c: '#ffffff' };\n`);
  await accepts('src/lib/a.ts', `export const c = ['#12', '#12345', '#add-item', 'bolum#1'];\n`);
});

test('textTransform and the case classes of a style are rejected', async () => {
  for (const code of [
    `export const s = { textTransform: 'uppercase' };\n`,
    `export const s = { 'textTransform': 'none' };\n`,
    `export const c = 'text-base capitalize';\n`,
  ]) {
    await rejects('[harf]', 'src/lib/a.ts', code);
  }
  for (const body of [
    `<Text className="uppercase">{n}</Text>`,
    `<Text className="text-base ios:lowercase">{n}</Text>`,
    `<Text className="!capitalize text-base">{n}</Text>`,
    '<Text className={`lowercase ${n}`}>{n}</Text>',
    `<Text style={{ textTransform: 'capitalize' }}>{n}</Text>`,
  ]) {
    await rejects('[harf]', 'src/features/x/components/A.tsx', jsx(body));
  }
  await accepts(
    'src/lib/a.ts',
    `export const c = ['uppercased', 'text-uppercase-x', 'lowercaseName', 'normal-case'];\n`,
  );
  // Tests write the banned forms as sample code.
  await accepts('test/a.test.ts', `export const s = { textTransform: 'uppercase' };\n`);
});

test('visible and spoken text comes from t()', async () => {
  const file = 'src/features/x/components/A.tsx';
  for (const body of [
    `<Text>Merhaba</Text>`,
    `<>Merhaba</>`,
    `<Text>{'Merhaba'}</Text>`,
    `<Text>{on ? 'Evet' : t('genel.hazirlaniyor')}</Text>`,
    `<Text>{on && 'Evet'}</Text>`,
    '<Text>{`Toplam ${n}`}</Text>',
    `<Text accessibilityLabel="Merhaba">{n}</Text>`,
    `<Text accessibilityHint={'Merhaba'}>{n}</Text>`,
    '<Text aria-label={`Sayfa ${n}`}>{n}</Text>',
    `<Text accessibilityLabel={on ? 'Evet' : undefined}>{n}</Text>`,
    `<Button label="Merhaba" />`,
    `<Stack.Screen options={{ title: 'Merhaba' }} />`,
  ]) {
    await rejects('[metin]', file, jsx(body));
  }
  await rejects('[metin]', 'src/app/a.tsx', jsx(`<Text>Merhaba</Text>`));
  await rejects('[metin]', 'src/lib/ui/A.tsx', jsx(`<Text>Merhaba</Text>`));

  for (const body of [
    `<Text>{t('genel.hazirlaniyor')}</Text>`,
    `<Text accessibilityLabel={t('genel.hazirlaniyor')} testID="ekran" className="text-base">{n}</Text>`,
    '<Text accessibilityLabel={`${n}: ${t(`tab.oku`)}`}>{`${n} / ${n}`}</Text>',
    `<Text>{n}{' '}{n}</Text>`,
    `<Text>{on === true ? n : null}</Text>`,
    `<Stack.Screen name="not/[id]" options={{ presentation: 'modal' }} />`,
  ]) {
    await accepts(file, jsx(body));
  }
});

test('the environment and Constants.expoConfig.extra are read in src/lib/env.ts only', async () => {
  const reads = [
    `export const a = process.env.APP_FLAVOR;\n`,
    `export const a = process['env'];\n`,
    `export const { env: a } = process;\n`,
    `import { env } from 'node:process';\nexport const a = env;\n`,
    `import C from 'expo-constants';\nexport const a = C.expoConfig?.extra;\n`,
    `import C from 'expo-constants';\nexport const a = C.expoConfig!.extra;\n`,
    `import C from 'expo-constants';\nexport const a = C.expoConfig?.extra?.flavor;\n`,
    `import C from 'expo-constants';\nconst { expoConfig } = C;\nexport const a = expoConfig?.extra;\n`,
    `import C from 'expo-constants';\nexport const { extra: a } = C.expoConfig!;\n`,
    `import C from 'expo-constants';\nexport const { expoConfig: { extra: a } = {} } = C;\n`,
  ];
  for (const code of reads) {
    for (const file of ['src/lib/a.ts', 'src/features/x/a.ts', 'src/app/a.tsx', 'src/lib/kv.ts']) {
      await rejects('[env]', file, code);
    }
    await accepts('src/lib/env.ts', code);
    await accepts('app.config.ts', code);
    await accepts('test/a.test.ts', code);
    await accepts('scripts/a.mjs', code);
  }
  await accepts('metro.config.js', `module.exports = process.env.APP_FLAVOR;\n`);
  await rejects('[env]', 'babel.config.js', `module.exports = process.env.APP_FLAVOR;\n`);
});

test('MMKV belongs to src/lib/kv.ts and Sentry to src/lib/telemetry', async () => {
  for (const [code, owner] of [
    [use('react-native-mmkv'), 'src/lib/kv.ts'],
    [`export const m = require('react-native-mmkv');\n`, 'src/lib/kv.ts'],
    [use('@sentry/react-native'), 'src/lib/telemetry/index.ts'],
    [
      `import type { Breadcrumb } from '@sentry/react-native';\nexport type B = Breadcrumb;\n`,
      'src/lib/telemetry/scrub.ts',
    ],
  ]) {
    for (const file of ['src/app/a.tsx', 'src/features/x/a.ts', 'src/lib/a.ts', 'src/db/a.ts']) {
      await rejects('[tek-sahip]', file, code);
    }
    await accepts(owner, code);
  }
  await rejects('[tek-sahip]', 'src/lib/kv.ts', use('@sentry/react-native'));
  await rejects('[tek-sahip]', 'src/lib/telemetry/index.ts', use('react-native-mmkv'));
  await accepts('metro.config.js', `module.exports = require('@sentry/react-native/metro');\n`);
});

test('the single owners keep the layer limits', async () => {
  for (const file of ['src/lib/env.ts', 'src/lib/kv.ts', 'src/lib/telemetry/index.ts']) {
    await rejects('[katman]', file, use('@/features/reader'));
  }
});

test('a lib or db folder inside a feature keeps the feature rules', async () => {
  for (const file of ['src/features/x/lib/a.ts', 'src/features/x/db/a.ts']) {
    await accepts(file, use('@/features/reader'));
    await rejects('[katman]', file, use('../../reader'));
  }
  await rejects('[env]', 'src/features/x/lib/env.ts', 'export const a = process.env.A;\n');
  await rejects('[tek-sahip]', 'src/features/x/lib/kv.ts', use('react-native-mmkv'));
  await rejects('[tek-sahip]', 'src/features/x/lib/telemetry/a.ts', use('@sentry/react-native'));
});

test('the locale rules of the root config survive in every block', async () => {
  const code = `export const a = (s: string) => s.toLocaleUpperCase();\n`;
  for (const file of [
    'src/app/a.tsx',
    'src/features/x/a.ts',
    'src/lib/env.ts',
    'src/lib/kv.ts',
    'app.config.ts',
    'test/a.test.ts',
  ]) {
    const tags = await tagsOf(file, code);
    assert.equal(tags.length, 1, `${file}: locale rule missing`);
  }
});

test('the lint script covers every source file', () => {
  const { scripts } = JSON.parse(readFileSync(resolve(projectDir, 'package.json'), 'utf8'));
  const targets = scripts.lint.split(/\s+/).slice(1);
  for (const target of targets) {
    assert.ok(existsSync(resolve(projectDir, target)), `lint target is missing: ${target}`);
  }
  // Generated or installed folders and files.
  const skipped = new Set([
    'node_modules',
    'dist',
    '.expo',
    '.turbo',
    'android',
    'ios',
    'expo-env.d.ts',
  ]);
  const sources = readdirSync(projectDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.([cm]?js|tsx?)$/.test(entry.name))
    .map((entry) => relative(projectDir, resolve(entry.parentPath, entry.name)).split(sep))
    .filter((parts) => !parts.some((part) => skipped.has(part)));
  assert.ok(sources.length > 20, 'no source files found');
  const missed = sources
    .filter((parts) => !targets.includes(parts[0]))
    .map((parts) => parts.join('/'));
  assert.deepEqual(missed, []);
});
