// App lint rules (A21.6; K-54 item 9): the layer limits, the single owners of native modules and build values,
// and the hex color, style case and hard-coded text bans. test/node/eslint-boundaries.test.mjs locks them.
//
// Every glob starts with '**/': see the note at the top of the root eslint.config.mjs. The layer globs also leave
// out the 'src' segment, so a shifted relative path cannot switch them off.
//
// ESLint does not merge two entries of the same rule, the later one replaces the earlier one. So every block
// below states the complete no-restricted-syntax and no-restricted-imports rules of its files, and the blocks are
// ordered from general to specific.
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import { baseConfig, localeRestrictedSyntax } from '../../eslint.config.mjs';

// ---------------------------------------------------------------------------------------------------------------
// Import restrictions: { regex, message }, matched against the module name as written.

const LAYER = '[katman] Yon: app -> features -> (db, packs, lib) -> packages/*.';

const deepFeature = {
  regex: '^@/features/[^/]+/(?!index$)',
  message:
    "[katman] Ozellige derin ice aktarma yasak; yalniz '@/features/<ad>' (index.ts) kullanilir.",
};

/** Any '..' after a real path segment ('@/lib/../features/x'), which would slip past the other patterns. */
const hiddenParent = {
  regex: '(^|/)(?!\\.\\.(/|$))[^/]+/\\.\\.(/|$)',
  message: "[katman] Yol ortasinda '..' kullanilmaz.",
};

const outsideApp = {
  regex: '^(\\./|\\.\\./)+(.*/)?(apps|packages)/',
  message: '[katman] Paylasilan paketler goreli yolla degil @mutalaa/* adiyla alinir.',
};

const common = [deepFeature, hiddenParent, outsideApp];

/** Routes may use every layer, but only through the '@/' alias. */
const appLayer = [
  ...common,
  {
    regex: '^(\\./)*(\\.\\./)+(.*/)?(features|db|packs|lib)(/|$)',
    message: "[katman] Rota dosyalari baska katmani yalniz '@/' takma adiyla alir.",
  },
];

/**
 * A file `depth` folders deep in a feature (1: features/<name>/file.ts). With `depth` or more leading '..' a
 * relative import leaves the feature; inside a feature only its own files are imported relatively.
 */
const featureLayer = (depth) => [
  ...common,
  { regex: '^@/app(/|$)', message: LAYER },
  {
    regex: `^(\\./)*${'\\.\\./'.repeat(depth - 1)}\\.\\.(/|$)`,
    message: "[katman] Ozellik klasorunden goreli yolla cikilmaz; '@/' takma adi kullanilir.",
  },
];

/** db, packs and lib may use each other and packages/*, never a feature or a route. */
const lowerLayer = [
  ...common,
  { regex: '^@/(app|features)(/|$)', message: LAYER },
  { regex: '^(\\./)*(\\.\\./)+(app|features)(/|$)', message: LAYER },
];

const singleOwners = {
  mmkv: {
    regex: '^react-native-mmkv(/|$)',
    message: '[tek-sahip] react-native-mmkv yalniz src/lib/kv.ts icinde kullanilir.',
  },
  sentry: {
    regex: '^@sentry/',
    message: '[tek-sahip] @sentry/* yalniz src/lib/telemetry icinde kullanilir.',
  },
  network: {
    regex: '^expo-network(/|$)',
    message: '[tek-sahip] expo-network yalniz src/lib/network.ts icinde kullanilir.',
  },
  // Installed, but it sends a request to a third party (K-56 item 9). No file lifts this one.
  netinfo: {
    regex: '^@react-native-community/netinfo(/|$)',
    message: '[ag] NetInfo kullanilmaz; ag durumu src/lib/network.ts dosyasindan okunur.',
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Syntax restrictions (esquery selectors). An esquery regex cannot contain '/', so it is written as \x2F.

const esqueryRegex = (source) => `/${source.replaceAll('/', String.raw`\x2F`)}/`;

/** require() and import(), which no-restricted-imports does not see. */
const dynamicImportSyntax = ({ regex, message }) => ({
  selector: [
    `ImportExpression > Literal.source[value=${esqueryRegex(regex)}]`,
    `CallExpression[callee.name='require'] > Literal.arguments[value=${esqueryRegex(regex)}]`,
    `TSImportType Literal[value=${esqueryRegex(regex)}]`,
  ].join(', '),
  message,
});

const ENV_MESSAGE =
  '[env] process.env ve Constants.expoConfig.extra yalniz src/lib/env.ts icinde okunur.';

const envSyntax = [
  "MemberExpression[object.name='process'][property.name='env']",
  "MemberExpression[object.name='process'][property.value='env']",
  "VariableDeclarator[init.name='process'] Property[key.name='env']",
  'ImportDeclaration[source.value=/^(node:)?process$/]',
  "MemberExpression[property.name='extra'][object.name='expoConfig']",
  "MemberExpression[property.name='extra'][object.property.name='expoConfig']",
  "MemberExpression[property.name='extra'][object.expression.property.name='expoConfig']",
  "VariableDeclarator[init.property.name='expoConfig'] > ObjectPattern > Property[key.name='extra']",
  // init.expression: C.expoConfig! and C?.expoConfig.
  "VariableDeclarator[init.expression.property.name='expoConfig'] > ObjectPattern > Property[key.name='extra']",
  "Property[key.name='expoConfig'] Property[key.name='extra']",
].map((selector) => ({ selector, message: ENV_MESSAGE }));

// #rgb, #rgba, #rrggbb and #rrggbbaa, also inside a longer string such as a class name.
const HEX = String.raw`/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9A-Za-z_\-])/`;
const COLOR_MESSAGE =
  '[renk] Onaltilik renk kodu yazilmaz; renkler packages/ui-tokens jetonlarindan gelir.';

const colorSyntax = [`Literal[value=${HEX}]`, `TemplateElement[value.raw=${HEX}]`].map(
  (selector) => ({ selector, message: COLOR_MESSAGE }),
);

// Android changes the case of a textTransform with the locale of the device, not of the text: a phone that is not
// set to Turkish turns i into I. Text changes case in JavaScript (trUpper and trLower of lib/i18n). The class
// names are matched as whole words of a class list, with or without a variant (ios:...) or the ! modifier.
const CASE_CLASS = String.raw`/(^|[\s:!])(uppercase|lowercase|capitalize)(\s|$)/`;
const CASE_MESSAGE =
  '[harf] textTransform ve buyuk-kucuk harf siniflari yazilmaz; trUpper/trLower (lib/i18n) kullanin.';

const caseSyntax = [
  "Property[key.name='textTransform']",
  "Property[key.value='textTransform']",
  `Literal[value=${CASE_CLASS}]`,
  `TemplateElement[value.raw=${CASE_CLASS}]`,
].map((selector) => ({ selector, message: CASE_MESSAGE }));

const NON_BLANK = String.raw`/\S/`;
// A letter of the Latin (Turkish included) or Arabic script: separators such as ': ' in a template are allowed.
const LETTER = String.raw`/[A-Za-z\u00C0-\u024F\u0600-\u06FF]/`;
const TEXT_ATTRIBUTES =
  '/^(accessibilityLabel|accessibilityHint|aria-label|title|placeholder|alt|label|headerTitle)$/';
const TEXT_PROPERTIES =
  '/^(title|headerTitle|headerBackTitle|tabBarLabel|tabBarAccessibilityLabel|accessibilityLabel|accessibilityHint|placeholder)$/';
const TEXT_MESSAGE =
  '[metin] Gorunen ve okunan metin src/lib/i18n/tr.ts icinde olmali; t() kullanin.';

const textContainers = [
  ':matches(JSXElement, JSXFragment) > JSXExpressionContainer',
  `JSXAttribute[name.name=${TEXT_ATTRIBUTES}] > JSXExpressionContainer`,
];

const uiTextSyntax = [
  `:matches(JSXElement, JSXFragment) > JSXText[value=${NON_BLANK}]`,
  `JSXAttribute[name.name=${TEXT_ATTRIBUTES}] > Literal[value=${NON_BLANK}]`,
  ...textContainers.flatMap((container) => [
    `${container} > Literal[value=${NON_BLANK}]`,
    `${container} > :matches(ConditionalExpression, LogicalExpression) > Literal[value=${NON_BLANK}]`,
    `${container} > TemplateLiteral > TemplateElement[value.raw=${LETTER}]`,
  ]),
  // Screen options: options={{ title: '...' }}.
  `Property[key.name=${TEXT_PROPERTIES}] > Literal.value[value=${NON_BLANK}]`,
].map((selector) => ({ selector, message: TEXT_MESSAGE }));

// ---------------------------------------------------------------------------------------------------------------

/**
 * The two config entries (.tsx and the rest) with the complete rules of the files matched by `glob`, which has no
 * extension. Each `allow` flag lifts one restriction for those files.
 */
function block(glob, { layer = [], allow = {} } = {}) {
  const patterns = [
    ...layer,
    ...Object.entries(singleOwners)
      .filter(([name]) => !allow[name])
      .map(([, restriction]) => restriction),
  ];
  const syntax = [
    ...localeRestrictedSyntax,
    ...(allow.env ? [] : envSyntax),
    ...(allow.color ? [] : colorSyntax),
    ...(allow.textCase ? [] : caseSyntax),
    ...patterns.map(dynamicImportSyntax),
  ];
  const rules = (extraSyntax) => ({
    'no-restricted-imports': patterns.length === 0 ? 'off' : ['error', { patterns }],
    'no-restricted-syntax': ['error', ...syntax, ...extraSyntax],
  });
  return [
    { files: [`${glob}.{ts,js,mjs,cjs}`], rules: rules([]) },
    { files: [`${glob}.tsx`], rules: rules(allow.uiText ? [] : uiTextSyntax) },
  ];
}

const FEATURE_DEPTHS = [1, 2, 3, 4, 5];
/** Build scripts and tests run in Node or Jest: they may read the environment. */
const TOOLING = { env: true };
const TESTS = {
  env: true,
  color: true,
  textCase: true,
  uiText: true,
  mmkv: true,
  sentry: true,
  network: true,
};

export default defineConfig([
  ...baseConfig,
  { ignores: ['**/src/db/migrations/**', '**/*.generated.js'] },
  reactHooks.configs.flat.recommended,
  {
    // babel.config.js, metro.config.js, tailwind.config.js and what they load are CommonJS files that Node loads.
    files: ['**/*.js', '**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },

  // Every file.
  ...block('**/*'),

  // Layers. A feature may have a lib or db folder of its own, so the feature blocks come after these.
  ...block('**/app/**/*', { layer: appLayer }),
  ...['db', 'packs', 'lib'].flatMap((dir) => block(`**/${dir}/**/*`, { layer: lowerLayer })),
  ...FEATURE_DEPTHS.flatMap((depth) =>
    block(`**/features/${'*/'.repeat(depth)}*`, { layer: featureLayer(depth) }),
  ),

  // The single owners.
  ...block('**/src/lib/env', { layer: lowerLayer, allow: { env: true } }),
  ...block('**/src/lib/kv', { layer: lowerLayer, allow: { mmkv: true } }),
  ...block('**/src/lib/network', { layer: lowerLayer, allow: { network: true } }),
  ...block('**/src/lib/telemetry/**/*', { layer: lowerLayer, allow: { sentry: true } }),

  // Build configuration, scripts and tests.
  ...block('**/app.config', { allow: TOOLING }),
  // Metro loads this file in Node: it reads APP_FLAVOR and takes its config from @sentry/react-native/metro.
  ...block('**/metro.config', { allow: { env: true, sentry: true } }),
  ...block('**/scripts/**/*', { allow: TOOLING }),
  ...block('**/test/**/*', { allow: TESTS }),

  prettier,
]);
