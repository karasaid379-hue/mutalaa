// Rules of the design set that no type and no lint rule holds (A22.0, A22.3, A22.4): the forbidden colour pairs
// in a class list, banned classes, the source record of the Reusables files, the icons and the type sizes.
import { describe, expect, it, jest } from '@jest/globals';
import { forbiddenPairs, typography, type TypeRole } from '@mutalaa/ui-tokens/tokens';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import * as icons from '../src/lib/ui/icons';
import { cappedLineHeight, FAMILIES, scaleLimit, textStyle } from '../src/lib/ui/typography';

const SRC = join(__dirname, '..', 'src');
const REUSABLES = join(SRC, 'lib', 'ui', 'reusables');

function files(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)],
  );
}

const sources = files(SRC)
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => ({
    file: relative(SRC, file).replaceAll('\\', '/'),
    text: readFileSync(file, 'utf8'),
  }));

/** Every string literal of a source file. */
const literals = (text: string) =>
  [...text.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? '',
  );

const preset = jest.requireActual<{ theme: { colors: Record<string, string> } }>(
  '@mutalaa/ui-tokens/nativewind-preset',
);

/** Token name of a colour class, also for the names of Reusables: "accent" is the token "secim". */
function token(name: string): string | undefined {
  return /var\(--([a-z0-9-]+)\)/.exec(preset.theme.colors[name] ?? '')?.[1];
}

/** The text and ground tokens of one class list, without variants (active:) and alpha (/90). */
function colours(classList: string) {
  const parts = classList.split(/\s+/).map((part) => part.slice(part.lastIndexOf(':') + 1));
  const of = (prefix: string) =>
    parts
      .filter((part) => part.startsWith(prefix))
      .map((part) => token(part.slice(prefix.length).split('/')[0]!))
      .filter((name): name is string => name !== undefined);
  return { text: of('text-'), ground: of('bg-') };
}

function forbidden(classList: string): string[] {
  const { text, ground } = colours(classList);
  return forbiddenPairs
    .filter(({ on, arka }) => text.includes(on) && ground.includes(arka))
    .map(({ on, arka }) => `${on} / ${arka}`);
}

/** Classes the app must not use, with the reason. */
const BANNED: readonly (readonly [RegExp, string])[] = [
  [/(^|\s)([a-z]+:)*dark:/, 'dark: (the themes are variables)'],
  [/(^|\s)([a-z]+:)*animate-/, 'animate-* (NativeWind issue 1875)'],
  [/(^|[\s:])(bg|text|border|fill|stroke)-chart-/, 'chart colours are not defined'],
  [/(^|[\s:])ring-[a-z-]+\/[0-9]/, 'a see-through focus ring'],
  [/(^|\s)sr-only(\s|$)/, 'sr-only text of the web'],
];

describe('class lists', () => {
  it('the scan finds a forbidden pair, also under a Reusables name', () => {
    expect(forbidden('bg-accent text-altin-metin')).toEqual(['altin-metin / secim']);
    expect(forbidden('active:bg-secim/50 text-altin-metin')).toEqual(['altin-metin / secim']);
    expect(forbidden('bg-yuzey text-metin')).toEqual([]);
  });

  it('no class list of the app holds a forbidden pair', () => {
    const found = sources.flatMap(({ file, text }) =>
      literals(text).flatMap((literal) => forbidden(literal).map((pair) => `${file}: ${pair}`)),
    );
    expect(found).toEqual([]);
  });

  it.each(BANNED)('the app has no %s (%s)', (pattern) => {
    const found = sources.flatMap(({ file, text }) =>
      literals(text)
        .filter((literal) => pattern.test(literal))
        .map((literal) => `${file}: ${literal}`),
    );
    expect(found).toEqual([]);
  });

  it('the scan finds the banned classes', () => {
    for (const literal of ['dark:bg-input', 'active:dark:bg-input', 'animate-pulse', 'sr-only']) {
      expect(BANNED.some(([pattern]) => pattern.test(literal))).toBe(true);
    }
    expect(BANNED.some(([pattern]) => pattern.test('border-ring/50 ring-ring/50'))).toBe(true);
  });
});

interface SourceRecord {
  component: string;
  source_url: string;
  source_commit: string;
  source_sha256: string;
  adaptations: string[];
}

describe('Reusables files', () => {
  const records = JSON.parse(
    readFileSync(join(REUSABLES, 'kaynak.json'), 'utf8'),
  ) as SourceRecord[];
  const components = readdirSync(REUSABLES).filter((file) => /\.tsx?$/.test(file));

  it('every file has a record and every record a file', () => {
    expect(records.map((record) => record.component).sort()).toEqual(
      components.map((file) => file.replace(/\.tsx?$/, '')).sort(),
    );
  });

  it('every record names the file at one commit', () => {
    for (const record of records) {
      expect(record.source_commit).toMatch(/^[0-9a-f]{40}$/);
      expect(record.source_url).toContain(`/${record.source_commit}/`);
      expect(record.source_url).toContain(`/${record.component}.ts`);
      expect(record.source_sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('a file without adaptations is the upstream file, byte for byte', () => {
    const unchanged = records.filter((record) => record.adaptations.length === 0);
    expect(unchanged.map((record) => record.component)).toEqual(['utils']);
    for (const record of unchanged) {
      const bytes = readFileSync(join(REUSABLES, `${record.component}.ts`));
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(record.source_sha256);
    }
  });

  it('nothing imports the folders of the upstream registry', () => {
    const found = sources.filter(({ text }) => /@\/(components\/ui|registry)\//.test(text));
    expect(found.map(({ file }) => file)).toEqual([]);
  });
});

describe('icons', () => {
  it('the 26 icons of the design are in the library', () => {
    expect(Object.keys(icons)).toHaveLength(26);
    for (const [name, icon] of Object.entries(icons)) {
      expect({ name, type: typeof icon }).not.toEqual({ name, type: 'undefined' });
    }
  });

  it('screens take icons from lib/ui only, one file each', () => {
    const importers = sources.filter(({ text }) => /from 'lucide-react-native/.test(text));
    const allowed = ['lib/ui/Icon.tsx', 'lib/ui/icons.ts'];
    expect(importers.map(({ file }) => file).filter((file) => !allowed.includes(file))).toEqual([]);
    // The package root would bring the whole set into the bundle; a type import leaves nothing.
    for (const { text } of importers) {
      expect(text).not.toMatch(/import \{[^}]*\} from 'lucide-react-native';/);
    }
  });
});

describe('type roles', () => {
  const roles = Object.keys(typography) as TypeRole[];

  it('every family of the tokens has an embedded one', () => {
    for (const role of roles) {
      expect(FAMILIES[typography[role].family]).toBeDefined();
    }
  });

  it('draws the default step at the sizes of the design table', () => {
    const sizes = Object.fromEntries(roles.map((role) => [role, textStyle(role).fontSize]));
    expect(sizes).toEqual({
      'okuma-tr': 18,
      'okuma-tr-dipnot': 15,
      'okuma-ar-kuran': 30,
      'okuma-ar-metin-ici': 21,
      'okuma-lugat': 12,
      'baslik-buyuk': 28,
      baslik: 22,
      'alt-baslik': 17,
      govde: 17,
      aciklama: 15,
      dipnot: 13,
      etiket: 12,
    });
    expect(textStyle('govde')).toEqual({
      fontFamily: 'IBMPlexSans',
      fontSize: 17,
      lineHeight: 22,
    });
    expect(textStyle('okuma-ar-kuran').fontFamily).toBe('AmiriQuran-Regular');
  });

  it('follows the slider in the reading roles only', () => {
    expect(textStyle('okuma-tr', 8).fontSize).toBe(26);
    expect(textStyle('okuma-ar-kuran', 10).fontSize).toBe(60);
    expect(textStyle('okuma-lugat', 1).fontSize).toBe(11);
    expect(textStyle('govde', 8).fontSize).toBe(17);
  });

  it('limits the system scale of the interface and not of the reading roles', () => {
    expect(scaleLimit('govde')).toBe(2);
    expect(scaleLimit('okuma-tr')).toBeUndefined();
    expect(scaleLimit('okuma-ar-kuran')).toBeUndefined();
  });

  it('lowers the line height of a capped text on Android only', () => {
    expect(cappedLineHeight(16, 1.3, 2, 'android')).toBeCloseTo(10.4);
    expect(cappedLineHeight(16, 1.3, 1.2, 'android')).toBe(16);
    expect(cappedLineHeight(16, undefined, 2, 'android')).toBe(16);
    expect(cappedLineHeight(16, 1.3, 2, 'ios')).toBe(16);
  });
});
