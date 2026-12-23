// Token compiler (A22.2): tokens.json -> tokens.ts, the NativeWind preset, the Tailwind v4 stylesheet and the
// contrast report. Pure functions; build.ts writes the files. Used at build time only, so it may use the
// devDependencies (ajv, culori).
import { Ajv2020 } from 'ajv/dist/2020.js';
import { wcagContrast } from 'culori';

export type ThemeKey = 'kagit' | 'ahar' | 'gece';
type ThemeColor = Record<ThemeKey, string>;
type Alias = { ayni: string };
export type ComponentColor = string | { renk: string; alfa: number; zemin: string };

export interface TypeSpec {
  aile: string;
  boyut?: number;
  turkceCarpani?: number;
  enAz?: number;
  satirPt?: number;
  satirOrani?: number;
  agirlik: number;
  olcek: 'turkce' | 'arapca' | 'sistem';
}

export interface Tokens {
  meta: { ad: string; surum: string };
  temalar: ThemeKey[];
  renk: Record<string, ThemeColor | Alias> & {
    vurgu: Record<string, { ad: string; zemin: ThemeColor; isaret: ThemeColor }>;
  };
  yalnizSus: string[];
  perde: Record<ThemeKey, { renk: string; alfa: number }>;
  metinRenkleri: string[];
  zeminRenkleri: string[];
  yasak: { on: string; arka: string; temalar: ThemeKey[] }[];
  kontrast: { on: string; arka: string; enAz: number }[];
  bilesen: { ad: string; on: ComponentColor; arka: ComponentColor; enAz?: number }[];
  aileler: Record<string, { css: string; yedek: string }>;
  yazi: Record<string, TypeSpec>;
  olcekSiniri: { sistem: number; sekme: number };
  kademe: { turkce: number[]; arapca: number[]; varsayilan: number };
  bosluk: Record<string, number>;
  kose: Record<string, number>;
  hareket: Record<string, number>;
  egri: number[];
  hedef: number;
}

/** Threshold of normal text: a text and ground pair below it must be listed in `yasak`. */
export const TEXT_THRESHOLD = 4.5;

export class TokenError extends Error {
  constructor(readonly problems: string[]) {
    super(`Jetonlar gecersiz (packages/ui-tokens/src/tokens.json):\n- ${problems.join('\n- ')}`);
    this.name = 'TokenError';
  }
}

export function validateSchema(data: unknown, schema: object): asserts data is Tokens {
  const validate = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true }).compile(
    schema,
  );
  if (validate(data)) return;
  throw new TokenError(
    (validate.errors ?? []).map(
      (error) =>
        `${error.instancePath || '/'} ${error.message ?? ''} ${JSON.stringify(error.params)}`,
    ),
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Colours

type Rgb = [number, number, number];

export function parseHex(hex: string): Rgb {
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16)) as Rgb;
}

/** `top` with `alpha` painted over `bottom`, in sRGB as a screen does it. */
export function composite(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  return top.map((value, index) => value * alpha + bottom[index]! * (1 - alpha)) as Rgb;
}

export function ratio(one: Rgb, other: Rgb): number {
  const color = ([r, g, b]: Rgb) => ({ mode: 'rgb' as const, r: r / 255, g: g / 255, b: b / 255 });
  return wcagContrast(color(one), color(other));
}

export function colorOf(tokens: Tokens, theme: ThemeKey, name: string): string {
  const parts = name.split('.');
  if (parts[0] === 'vurgu') {
    const entry = tokens.renk.vurgu[parts[1] ?? ''];
    const color =
      parts[2] === 'zemin' || parts[2] === 'isaret' ? entry?.[parts[2]][theme] : undefined;
    if (color !== undefined) return color;
  } else {
    const entry = tokens.renk[name];
    if (entry !== undefined && parts.length === 1) {
      if ('ayni' in entry) return colorOf(tokens, theme, (entry as Alias).ayni);
      return (entry as ThemeColor)[theme];
    }
  }
  throw new TokenError([`bilinmeyen renk: ${name}`]);
}

/** 'vurgu.*.x' stands for every highlight; on both sides of a pair it stands for the same one. */
export function expandPair(tokens: Tokens, on: string, arka: string): [string, string][] {
  if (!on.includes('*') && !arka.includes('*')) return [[on, arka]];
  return Object.keys(tokens.renk.vurgu).map((name) => [
    on.replace('*', name),
    arka.replace('*', name),
  ]);
}

export function expandNames(tokens: Tokens, names: string[]): string[] {
  return names.flatMap((name) => expandPair(tokens, name, name).map(([one]) => one));
}

function componentRgb(tokens: Tokens, theme: ThemeKey, color: ComponentColor): Rgb {
  if (typeof color === 'string') return parseHex(colorOf(tokens, theme, color));
  return composite(
    parseHex(colorOf(tokens, theme, color.renk)),
    color.alfa,
    parseHex(colorOf(tokens, theme, color.zemin)),
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Contrast

export interface PairRow {
  on: string;
  arka: string;
  theme: ThemeKey;
  ratio: number;
  enAz: number;
}

export interface MatrixRow {
  on: string;
  arka: string;
  theme: ThemeKey;
  ratio: number;
  forbidden: boolean;
}

export interface ComponentRow {
  ad: string;
  theme: ThemeKey;
  ratio: number;
  enAz?: number;
}

export interface ContrastReport {
  pairs: PairRow[];
  matrix: MatrixRow[];
  components: ComponentRow[];
  problems: string[];
}

/** Ratios are compared unrounded: 4.46 does not pass 4.5, although it is shown as 4.5. */
export function contrastReport(tokens: Tokens): ContrastReport {
  const problems: string[] = [];
  const short = (value: number) => value.toFixed(3);

  const pairs: PairRow[] = [];
  for (const rule of tokens.kontrast) {
    for (const [on, arka] of expandPair(tokens, rule.on, rule.arka)) {
      for (const theme of tokens.temalar) {
        const value = ratio(
          parseHex(colorOf(tokens, theme, on)),
          parseHex(colorOf(tokens, theme, arka)),
        );
        pairs.push({ on, arka, theme, ratio: value, enAz: rule.enAz });
        if (value < rule.enAz) {
          problems.push(`${theme}: ${on} / ${arka} = ${short(value)} < ${rule.enAz}`);
        }
      }
    }
  }

  const forbidden = new Set<string>();
  for (const entry of tokens.yasak) {
    for (const [on, arka] of expandPair(tokens, entry.on, entry.arka)) {
      for (const theme of entry.temalar) forbidden.add(`${theme} ${on} ${arka}`);
    }
  }
  const matrix: MatrixRow[] = [];
  for (const on of tokens.metinRenkleri) {
    for (const arka of expandNames(tokens, tokens.zeminRenkleri)) {
      for (const theme of tokens.temalar) {
        const value = ratio(
          parseHex(colorOf(tokens, theme, on)),
          parseHex(colorOf(tokens, theme, arka)),
        );
        const listed = forbidden.delete(`${theme} ${on} ${arka}`);
        matrix.push({ on, arka, theme, ratio: value, forbidden: listed });
        if (value < TEXT_THRESHOLD && !listed) {
          problems.push(
            `${theme}: ${on} / ${arka} = ${short(value)} < ${TEXT_THRESHOLD}, yasak listesinde yok`,
          );
        }
        if (value >= TEXT_THRESHOLD && listed) {
          problems.push(
            `${theme}: ${on} / ${arka} = ${short(value)} esigi geciyor, yasak listesinden cikarin`,
          );
        }
      }
    }
  }
  for (const rest of forbidden) problems.push(`yasak listesinde matris disi cift: ${rest}`);

  const components: ComponentRow[] = [];
  for (const state of tokens.bilesen) {
    for (const theme of tokens.temalar) {
      const value = ratio(
        componentRgb(tokens, theme, state.on),
        componentRgb(tokens, theme, state.arka),
      );
      components.push({
        ad: state.ad,
        theme,
        ratio: value,
        ...(state.enAz === undefined ? {} : { enAz: state.enAz }),
      });
      if (state.enAz !== undefined && value < state.enAz) {
        problems.push(`${theme}: ${state.ad} = ${short(value)} < ${state.enAz}`);
      }
    }
  }
  return { pairs, matrix, components, problems };
}

/** Rules that the schema cannot express. */
export function semanticProblems(tokens: Tokens): string[] {
  const problems: string[] = [];
  const texts = [
    ...tokens.metinRenkleri,
    ...tokens.kontrast.map((rule) => rule.on),
    ...tokens.bilesen.map((state) => (typeof state.on === 'string' ? state.on : state.on.renk)),
  ];
  for (const name of tokens.yalnizSus) {
    if (texts.includes(name))
      problems.push(`${name} yalniz sus icindir, metin rolunde kullanilamaz`);
  }
  const { turkce, arapca, varsayilan } = tokens.kademe;
  for (const [role, spec] of Object.entries(tokens.yazi)) {
    const steps = spec.olcek === 'turkce' ? turkce : spec.olcek === 'arapca' ? arapca : null;
    if (spec.boyut !== undefined && (role === 'okuma-tr' || role === 'okuma-ar-kuran')) {
      if (steps?.[varsayilan - 1] !== spec.boyut) {
        problems.push(`${role}.boyut varsayilan kademeye esit degil`);
      }
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------------------------
// Outputs

const camel = (name: string) =>
  name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
const channels = (hex: string) => parseHex(hex).join(' ');
const json = (value: unknown) => JSON.stringify(value, null, 2);
const HEADER = 'Generated by packages/ui-tokens/src/build.ts from src/tokens.json. Do not edit.';

const colorNames = (tokens: Tokens) => Object.keys(tokens.renk).filter((name) => name !== 'vurgu');
const highlightNames = (tokens: Tokens) => Object.keys(tokens.renk.vurgu);

/** Every theme colour as a flat kebab name, the highlights included. */
function flatColors(tokens: Tokens, theme: ThemeKey): [string, string][] {
  return [
    ...colorNames(tokens).map((name): [string, string] => [name, colorOf(tokens, theme, name)]),
    ...highlightNames(tokens).flatMap((name) =>
      (['zemin', 'isaret'] as const).map((part): [string, string] => [
        `vurgu-${name}-${part}`,
        colorOf(tokens, theme, `vurgu.${name}.${part}`),
      ]),
    ),
  ];
}

function veil(tokens: Tokens, theme: ThemeKey): string {
  const { renk, alfa } = tokens.perde[theme];
  return `rgba(${parseHex(renk).join(', ')}, ${alfa})`;
}

/** Line height in points: given for the interface roles, a ratio for the reading roles. */
function linePt(spec: TypeSpec): number {
  return spec.satirPt ?? Math.round((spec.boyut ?? 0) * (spec.satirOrani ?? 1));
}

export function tokensModule(tokens: Tokens): string {
  const themes = tokens.temalar;
  const byTheme = <T>(build: (theme: ThemeKey) => T) =>
    Object.fromEntries(themes.map((theme) => [theme, build(theme)]));
  const colors = byTheme((theme) => ({
    ...Object.fromEntries(
      colorNames(tokens).map((name) => [camel(name), colorOf(tokens, theme, name)]),
    ),
    perde: veil(tokens, theme),
  }));
  const highlights = byTheme((theme) =>
    Object.fromEntries(
      highlightNames(tokens).map((name) => [
        name,
        {
          zemin: colorOf(tokens, theme, `vurgu.${name}.zemin`),
          isaret: colorOf(tokens, theme, `vurgu.${name}.isaret`),
        },
      ]),
    ),
  );
  const themeVars = byTheme((theme) =>
    Object.fromEntries([
      ...flatColors(tokens, theme).map(([name, hex]) => [`--${name}`, channels(hex)]),
      ['--perde', veil(tokens, theme)],
    ]),
  );
  const typography = Object.fromEntries(
    Object.entries(tokens.yazi).map(([role, spec]) => [
      role,
      {
        family: spec.aile,
        weight: spec.agirlik,
        scale: spec.olcek,
        ...(spec.boyut === undefined ? {} : { size: spec.boyut }),
        ...(spec.turkceCarpani === undefined ? {} : { turkishFactor: spec.turkceCarpani }),
        ...(spec.enAz === undefined ? {} : { minSize: spec.enAz }),
        ...(spec.satirPt === undefined
          ? { lineRatio: spec.satirOrani }
          : { lineHeight: spec.satirPt }),
      },
    ]),
  );
  const forbiddenPairs = tokens.yasak.flatMap((entry) =>
    expandPair(tokens, entry.on, entry.arka).map(([on, arka]) => ({
      on: on.replaceAll('.', '-'),
      arka: arka.replaceAll('.', '-'),
      themes: entry.temalar,
    })),
  );
  const colorKeys = [...colorNames(tokens).map(camel), 'perde'];
  const union = (names: string[]) => names.map((name) => `'${name}'`).join(' | ');
  return `// ${HEADER}

export const version = '${tokens.meta.surum}';
export const themes = ${json(themes)} as const;
export type ThemeName = (typeof themes)[number];
export type ColorName = ${union(colorKeys)};
export type HighlightName = ${union(highlightNames(tokens))};

/** Raw colours for the places that need a value (SVG, Reanimated, the navigator). */
export const colors: Readonly<Record<ThemeName, Readonly<Record<ColorName, string>>>> = ${json(colors)};

export const highlights: Readonly<
  Record<ThemeName, Readonly<Record<HighlightName, { zemin: string; isaret: string }>>>
> = ${json(highlights)};

export const highlightLabels: Readonly<Record<HighlightName, string>> = ${json(
    Object.fromEntries(Object.entries(tokens.renk.vurgu).map(([name, entry]) => [name, entry.ad])),
  )};

/** CSS variables of each theme for NativeWind's vars(): RGB channels, so that alpha modifiers work. */
export const themeVars: Readonly<Record<ThemeName, Readonly<Record<\`--\${string}\`, string>>>> = ${json(themeVars)};

export const typography = ${json(typography)} as const;
export type TypeRole = keyof typeof typography;

export const steps = ${json(tokens.kademe)} as const;
export const fontScaleLimit = ${json({ system: tokens.olcekSiniri.sistem, tab: tokens.olcekSiniri.sekme })} as const;
export const fontFamilies = ${json(tokens.aileler)} as const;
export const spacing = ${json(tokens.bosluk)} as const;
export const radius = ${json(tokens.kose)} as const;
export const motion = ${json(tokens.hareket)} as const;
export const easing = ${json(tokens.egri)} as const;
export const touchTarget = ${tokens.hedef};

/** Text and ground pairs below 4.5:1 (flat class names). Code must not put them together. */
export const forbiddenPairs: readonly {
  readonly on: string;
  readonly arka: string;
  readonly themes: readonly ThemeName[];
}[] = ${json(forbiddenPairs)};

/** Names React Native Reusables uses, and the token each one stands for. */
export const componentColorNames: Readonly<Record<string, string>> = ${json(COMPONENT_COLORS)};
`;
}

/** React Native Reusables colour names and their tokens (A22.4). chart-* is deliberately not defined. */
export const COMPONENT_COLORS: Readonly<Record<string, string>> = {
  background: 'yuzey',
  foreground: 'metin',
  card: 'yuzey-ust',
  'card-foreground': 'metin',
  popover: 'yuzey-ust',
  'popover-foreground': 'metin',
  primary: 'baglanti',
  'primary-foreground': 'baglanti-ustu',
  secondary: 'yuzey-cukur',
  'secondary-foreground': 'metin',
  muted: 'yuzey-cukur',
  'muted-foreground': 'metin-ikincil',
  accent: 'secim',
  'accent-foreground': 'metin',
  destructive: 'isaret',
  'destructive-foreground': 'isaret-ustu',
  border: 'cizgi',
  input: 'cizgi-guclu',
  ring: 'baglanti',
};

/** Tailwind 3 spacing keys; NativeWind's rem is 14 px, so every step is given in px (key x 4). */
const SPACING_KEYS = [
  0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44,
  48, 52, 56, 60, 64, 72, 80, 96,
];

/** Tailwind size names that the component library writes, mapped to the interface roles. */
const SIZE_ALIASES: Record<string, string> = {
  xs: 'etiket',
  sm: 'aciklama',
  base: 'govde',
  lg: 'alt-baslik',
  xl: 'baslik',
  '2xl': 'baslik-buyuk',
};

/** Font size class names of the preset (text-<name>); tailwind-merge has to know them. */
export function fontSizeNames(tokens: Tokens): string[] {
  return [
    ...Object.keys(tokens.yazi).filter((role) => tokens.yazi[role]!.olcek === 'sistem'),
    ...Object.keys(SIZE_ALIASES),
  ];
}

/** Size and line height, in px, of each font size class. */
function fontSizes(tokens: Tokens): [string, number, number][] {
  return fontSizeNames(tokens).map((name) => {
    const spec = tokens.yazi[SIZE_ALIASES[name] ?? name]!;
    return [name, spec.boyut!, linePt(spec)];
  });
}

export function nativewindPreset(tokens: Tokens): string {
  const themed = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;
  const first = tokens.temalar[0]!;
  const colors = Object.fromEntries([
    ['transparent', 'transparent'],
    ...flatColors(tokens, first).map(([name]) => [name, themed(name)]),
    ...Object.entries(COMPONENT_COLORS).map(([name, token]) => [name, themed(token)]),
    ['perde', 'var(--perde)'],
  ]);
  const px = (value: number) => `${value}px`;
  const radius = tokens.kose;
  const theme = {
    colors,
    spacing: Object.fromEntries([
      ['px', '1px'],
      ...SPACING_KEYS.map((key) => [String(key), px(key * 4)]),
    ]),
    borderRadius: {
      none: '0px',
      xs: px(radius.xs!),
      sm: px(radius.sm!),
      DEFAULT: px(radius.sm!),
      md: px(radius.md!),
      lg: px(radius.lg!),
      xl: px(radius.xl!),
      full: px(radius.tam!),
    },
    fontSize: Object.fromEntries(
      fontSizes(tokens).map(([name, size, line]) => [name, [px(size), px(line)]]),
    ),
    extend: {
      borderColor: { DEFAULT: themed(COMPONENT_COLORS.border!) },
      ringColor: { DEFAULT: themed(COMPONENT_COLORS.ring!) },
      minHeight: { touch: px(tokens.hedef) },
      minWidth: { touch: px(tokens.hedef) },
    },
  };
  return `// ${HEADER}\nmodule.exports = ${json({ theme })};\n`;
}

export function tailwindStylesheet(tokens: Tokens): string {
  const block = (theme: ThemeKey, index: number) => {
    const selector = index === 0 ? `:root,\n[data-theme="${theme}"]` : `[data-theme="${theme}"]`;
    const lines = [
      ...flatColors(tokens, theme).map(([name, hex]) => `  --mt-${name}: ${hex};`),
      `  --mt-perde: ${veil(tokens, theme)};`,
      `  color-scheme: ${theme === 'gece' ? 'dark' : 'light'};`,
    ];
    return `${selector} {\n${lines.join('\n')}\n}`;
  };
  const inline = [
    ...flatColors(tokens, tokens.temalar[0]!).map(
      ([name]) => `  --color-${name}: var(--mt-${name});`,
    ),
    '  --color-perde: var(--mt-perde);',
    // Interface roles only; reading roles follow the slider and are computed from the tokens.
    ...fontSizes(tokens).flatMap(([name, size, line]) => [
      `  --text-${name}: ${size}px;`,
      `  --text-${name}--line-height: ${line}px;`,
    ]),
    ...Object.entries(tokens.aileler).map(
      ([name, family]) => `  --font-${name}: '${family.css}', ${family.yedek};`,
    ),
    ...Object.entries(tokens.kose)
      .filter(([name]) => name !== 'yok')
      .map(([name, value]) => `  --radius-${name}: ${value}px;`),
  ];
  const motion = [
    ...Object.entries(tokens.hareket).map(([name, value]) => `  --mt-sure-${name}: ${value}ms;`),
    `  --mt-egri: cubic-bezier(${tokens.egri.join(', ')});`,
  ];
  return `/* ${HEADER} */
@custom-variant dark (&:where([data-theme="gece"], [data-theme="gece"] *));

${tokens.temalar.map(block).join('\n\n')}

:root {
${motion.join('\n')}
}

@theme inline {
${inline.join('\n')}
}
`;
}

export function contrastMarkdown(tokens: Tokens, report: ContrastReport): string {
  const themes = tokens.temalar;
  const value = (number: number) => `${number.toFixed(1)} (${number.toFixed(3)})`;
  const table = (head: string[], rows: string[][]) =>
    [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
  /** One table row per name, one column per theme. */
  const grouped = <T extends { theme: ThemeKey }>(
    rows: T[],
    key: (row: T) => string[],
    cell: (row: T) => string,
  ) => {
    const result = new Map<
      string,
      { labels: string[]; cells: Partial<Record<ThemeKey, string>> }
    >();
    for (const row of rows) {
      const labels = key(row);
      const entry = result.get(labels.join('|')) ?? { labels, cells: {} };
      entry.cells[row.theme] = cell(row);
      result.set(labels.join('|'), entry);
    }
    return [...result.values()].map((entry) => [
      ...entry.labels,
      ...themes.map((theme) => entry.cells[theme] ?? ''),
    ]);
  };
  return `# Kontrast raporu

${HEADER}
Jeton sürümü ${tokens.meta.surum}. Oran bir ondalıkla gösterilir, parantez içindeki ham değerle karşılaştırılır.

## Zorunlu çiftler

${table(
  ['Ön', 'Arka', 'En az', ...themes],
  grouped(
    report.pairs,
    (row) => [row.on, row.arka, String(row.enAz)],
    (row) => value(row.ratio),
  ),
)}

## Bileşen durumları

Yarı saydam renkler gerçek zeminle birleştirilerek hesaplanır. "-" olan satırlara (devre dışı, süs) eşik uygulanmaz.

${table(
  ['Durum', 'En az', ...themes],
  grouped(
    report.components,
    (row) => [row.ad, row.enAz === undefined ? '-' : String(row.enAz)],
    (row) => value(row.ratio),
  ),
)}

## Metin ve zemin matrisi

"yasak" yazan birleşim ${TEXT_THRESHOLD}:1 altındadır ve kodda kullanılmaz.

${table(
  ['Metin', 'Zemin', ...themes],
  grouped(
    report.matrix,
    (row) => [row.on, row.arka],
    (row) => `${value(row.ratio)}${row.forbidden ? ' yasak' : ''}`,
  ),
)}
`;
}

/** Validates and compiles; throws TokenError and returns nothing usable when a rule is broken. */
export function generate(data: unknown, schema: object): Record<string, string> {
  validateSchema(data, schema);
  const problems = semanticProblems(data);
  if (problems.length > 0) throw new TokenError(problems);
  const report = contrastReport(data);
  if (report.problems.length > 0) throw new TokenError(report.problems);
  return {
    'tokens.ts': tokensModule(data),
    'nativewind-preset.cjs': nativewindPreset(data),
    'nativewind-preset.d.cts': `// ${HEADER}\ndeclare const preset: { theme: Record<string, unknown> };\nexport = preset;\n`,
    'tailwind.css': tailwindStylesheet(data),
    'kontrast.md': contrastMarkdown(data, report),
  };
}
