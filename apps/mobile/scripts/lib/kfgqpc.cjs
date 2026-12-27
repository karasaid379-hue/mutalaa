// The guard of the KFGQPC Hafs font (K-57 item 10). Its licence is unclear, so it is in no build, no archive and not in
// git; the drawing test shows its rows only on the machine of a developer who has put the file in place and asked for
// it. For metro.config.js, verify.mjs and check-eas-archive.mjs.
const path = require('node:path');

const mobileDir = path.resolve(__dirname, '..', '..');

exports.KFGQPC_FLAG = 'MUTALAA_KFGQPC';

/** Where the font is expected. `.tmp/` is git-ignored at every depth and forbidden in the EAS archive. */
exports.KFGQPC_FONT = path.join(mobileDir, '.tmp', 'kfgqpc', 'kfgqpc-hafs.ttf');

/** The module that Metro replaces with the font; on its own it exports null. */
exports.KFGQPC_MODULE = path.join(mobileDir, 'src', 'features', 'dev-tools', 'kfgqpc-font.ts');

const isOn = (value) => value !== undefined && !['', '0', 'false'].includes(value.toLowerCase());

/** `expo export` and `expo export:embed` write the bundle to disk; `--dev` gives them NODE_ENV=development too. */
const isExport = (argv) => argv.some((arg) => /^export(:embed)?$/.test(arg));

/**
 * True when the module is to be the font: MUTALAA_KFGQPC=1, APP_FLAVOR=dev and NODE_ENV=development, all three.
 *
 * Where the font must never be, the flag is an error whatever its value: in CI, on EAS, in `expo export` and in any
 * build type other than dev. An absent APP_FLAVOR means dev for the rest of the app, but not here: the build type has
 * to be named. `warn` gets the reason why a set flag does nothing.
 */
exports.kfgqpcEnabled = (env, warn = () => {}, argv = process.argv) => {
  const { [exports.KFGQPC_FLAG]: flag, APP_FLAVOR: flavor, NODE_ENV: mode, CI, EAS_BUILD } = env;
  if (flag === undefined) return false;
  if (isOn(CI) || isOn(EAS_BUILD)) {
    throw new Error(`${exports.KFGQPC_FLAG} CI ve EAS derlemesinde tanimlanamaz (K-57 madde 10).`);
  }
  if (isExport(argv)) {
    throw new Error(`${exports.KFGQPC_FLAG} expo export sirasinda tanimlanamaz (K-42 madde 9).`);
  }
  if (flavor !== undefined && flavor !== 'dev') {
    throw new Error(
      `${exports.KFGQPC_FLAG} yalniz dev derlemesinde tanimlanabilir; bu derleme: ${flavor}.`,
    );
  }
  const missing = [
    flag === '1' ? null : `${exports.KFGQPC_FLAG}=1`,
    flavor === 'dev' ? null : 'APP_FLAVOR=dev',
    mode === 'development' ? null : 'NODE_ENV=development',
  ].filter((name) => name !== null);
  if (missing.length === 0) return true;
  warn(`KFGQPC satirlari kapali; eksik: ${missing.join(', ')}.`);
  return false;
};

const FONT_FILE = /\.(ttf|otf|ttc|woff2?|zip)$/i;

/** By name: a font or an archive that is called after the complex or after its Uthmanic Hafs font. */
exports.isKfgqpcPath = (file) => {
  const name = file.slice(file.lastIndexOf('/') + 1);
  return FONT_FILE.test(name) && /kfgqpc|uthmanic_?hafs/i.test(name);
};

const SFNT = ['\x00\x01\x00\x00', 'OTTO', 'true', 'ttcf'];
/** The publisher in the name table: the Macintosh records are ASCII, the Windows records UTF-16BE. */
const PUBLISHER = ['KFGQPC', 'King Fahd'].flatMap((text) => [
  Buffer.from(text, 'latin1'),
  Buffer.from(text, 'utf16le').swap16(),
]);

/** By content, for a renamed file; the assets of `expo export` are named after their digest. */
exports.isKfgqpcFont = (bytes) =>
  SFNT.includes(bytes.toString('latin1', 0, 4)) && PUBLISHER.some((text) => bytes.includes(text));
