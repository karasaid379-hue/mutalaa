// Checks the android/ folder that `expo prebuild` wrote (A21.7, table of A21.5).
//
//   node scripts/check-prebuild.mjs [project folder]
//
// The project folder holds android/ and assets/fonts/SHA256SUMS; without an argument it is the copy made by
// prebuild-snapshot.mjs. These are the source manifests: the merged manifest, with the permissions of the
// libraries, exists only after a Gradle build and is checked on the device (A21.8, `dumpsys`).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { CheckError, UsageError, isMain, readText, resolveInRepo, runCli } from './lib/repo.mjs';
import { SNAPSHOT_DIR } from './prebuild-snapshot.mjs';

const require = createRequire(import.meta.url);
const { XML } = require('expo/config-plugins');

const MIN_SDK = '24';
const AUDIO_SERVICE = 'expo.modules.audio.service.AudioControlsService';

const permission = (name) => `android.permission.${name}`;
// May only appear as a removal (tools:node="remove").
const BLOCKED = [permission('RECORD_AUDIO')];
// Must not appear at all.
const ABSENT = [permission('FOREGROUND_SERVICE_MICROPHONE'), permission('POST_NOTIFICATIONS')];
const REQUIRED = [
  permission('FOREGROUND_SERVICE'),
  permission('FOREGROUND_SERVICE_MEDIA_PLAYBACK'),
  permission('MODIFY_AUDIO_SETTINGS'),
];

const isRemoval = (element) => element.$['tools:node'] === 'remove';

async function readManifest(file) {
  const xml = await XML.parseXMLAsync(readText(file));
  if (!xml?.manifest) throw new CheckError(`Manifest okunamadi: ${file}`);
  return xml.manifest;
}

/** uses-permission entries of one manifest, the SDK-bound variant included. */
function permissionsOf(manifest) {
  return [
    ...(manifest['uses-permission'] ?? []),
    ...(manifest['uses-permission-sdk-23'] ?? []),
  ].filter((element) => element.$);
}

const componentsOf = (manifest, tag) =>
  (manifest.application ?? []).flatMap((application) => application?.[tag] ?? []);

function checkPermissions(sets, problems) {
  for (const [set, entries] of sets) {
    for (const element of entries) {
      const name = element.$['android:name'];
      if (BLOCKED.includes(name) && !isRemoval(element)) {
        problems.push(`${set}: ${name} isteniyor (yalniz tools:node="remove" olabilir).`);
      }
      if (ABSENT.includes(name)) problems.push(`${set}: ${name} manifestte olmamali.`);
    }
  }
  const main = sets.get('main') ?? [];
  for (const name of REQUIRED) {
    if (!main.some((element) => element.$['android:name'] === name && !isRemoval(element))) {
      problems.push(`main: ${name} eksik.`);
    }
  }
}

function checkAudioService(manifest, problems) {
  const service = componentsOf(manifest, 'service').find(
    (element) => element.$?.['android:name'] === AUDIO_SERVICE && !isRemoval(element),
  );
  if (!service) {
    problems.push(`main: ${AUDIO_SERVICE} servisi eksik.`);
    return undefined;
  }
  const types = (service.$['android:foregroundServiceType'] ?? '').split('|');
  if (!types.includes('mediaPlayback')) {
    problems.push(`main: ${AUDIO_SERVICE} foregroundServiceType mediaPlayback degil.`);
  }
  if (service.$['android:exported'] !== 'false') {
    problems.push(`main: ${AUDIO_SERVICE} disa kapali degil (android:exported="false").`);
  }
  return service.$;
}

/** The keyboard layout mode of app.config.ts becomes windowSoftInputMode: resize, never pan (TrueSheet). */
function checkKeyboard(manifest, problems) {
  const activities = componentsOf(manifest, 'activity').filter((element) => element.$);
  for (const { $ } of activities) {
    if (($['android:windowSoftInputMode'] ?? '').split('|').includes('adjustPan')) {
      problems.push(`main: ${$['android:name']} adjustPan kullaniyor (klavye kipi pan olamaz).`);
    }
  }
  const mainActivity = activities.find((element) => element.$['android:name'] === '.MainActivity');
  const mode = mainActivity?.$['android:windowSoftInputMode'];
  if (!mode?.split('|').includes('adjustResize')) {
    problems.push(`main: .MainActivity windowSoftInputMode adjustResize degil (${mode ?? 'yok'}).`);
  }
  return mode;
}

function checkMinSdk(androidDir, problems) {
  const read = (...parts) => {
    const file = join(androidDir, ...parts);
    if (!existsSync(file)) {
      problems.push(`Dosya yok: android/${parts.join('/')}`);
      return '';
    }
    return readText(file);
  };

  const properties = [
    ...read('gradle.properties').matchAll(/^[ \t]*android\.minSdkVersion[ \t]*[=:](.*)$/gm),
  ].map((match) => match[1].trim());
  if (properties.length === 0 || properties.some((value) => value !== MIN_SDK)) {
    problems.push(
      `gradle.properties: android.minSdkVersion ${MIN_SDK} olmali (bulunan: ${properties.join(', ') || 'yok'}).`,
    );
  }

  // A literal number in a Gradle file would win over the property.
  const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gm, '');
  for (const parts of [['build.gradle'], ['app', 'build.gradle']]) {
    const text = withoutComments(read(...parts));
    for (const match of text.matchAll(/\bminSdk(?:Version)?[ \t]*(?:=|\(|[ \t])[ \t]*([0-9]+)/g)) {
      if (match[1] !== MIN_SDK) {
        problems.push(`${parts.join('/')}: minSdk ${match[1]} yazili (beklenen: ${MIN_SDK}).`);
      }
    }
  }
  const app = withoutComments(read('app', 'build.gradle'));
  if (!/\bminSdk(?:Version)?\b[^\n]*(rootProject\.ext\.minSdkVersion|\b24\b)/.test(app)) {
    problems.push('app/build.gradle: minSdkVersion rootProject.ext degerine bagli degil.');
  }
  return properties[0];
}

/** Every font of SHA256SUMS is in the Android assets under its PostScript name, byte for byte. */
function checkFonts(projectDir, problems) {
  const sumsFile = join(projectDir, 'assets', 'fonts', 'SHA256SUMS');
  if (!existsSync(sumsFile)) throw new UsageError(`Dosya yok: ${sumsFile}`);
  const fonts = [...readText(sumsFile).matchAll(/^([0-9a-f]{64}) \*([^/\r\n]+\.ttf)$/gm)];
  if (fonts.length === 0) problems.push('SHA256SUMS icinde yazi tipi yok.');

  const assets = join(projectDir, 'android', 'app', 'src', 'main', 'assets', 'fonts');
  const present = new Set(existsSync(assets) ? readdirSync(assets) : []);
  let found = 0;
  for (const [, expected, name] of fonts) {
    if (!present.has(name)) {
      problems.push(`Yazi tipi varligi yok: ${name}`);
      continue;
    }
    const actual = createHash('sha256')
      .update(readFileSync(join(assets, name)))
      .digest('hex');
    if (actual !== expected) problems.push(`Yazi tipi varligi farkli (SHA-256): ${name}`);
    else found += 1;
  }
  return { found, expected: fonts.length };
}

/** Returns { problems, facts }; an empty problem list means the check passed. */
export async function checkPrebuild(projectDir) {
  const androidDir = join(projectDir, 'android');
  const sourceDir = join(androidDir, 'app', 'src');
  const mainFile = join(sourceDir, 'main', 'AndroidManifest.xml');
  if (!existsSync(mainFile)) throw new UsageError(`Prebuild ciktisi yok: ${mainFile} bulunamadi.`);

  const problems = [];
  const manifests = new Map();
  for (const set of readdirSync(sourceDir).sort()) {
    const file = join(sourceDir, set, 'AndroidManifest.xml');
    if (existsSync(file)) manifests.set(set, await readManifest(file));
  }
  const permissions = new Map(
    [...manifests].map(([set, manifest]) => [set, permissionsOf(manifest)]),
  );
  const main = manifests.get('main');

  checkPermissions(permissions, problems);
  const service = checkAudioService(main, problems);
  const windowSoftInputMode = checkKeyboard(main, problems);
  const minSdk = checkMinSdk(androidDir, problems);
  const fonts = checkFonts(projectDir, problems);

  return {
    problems,
    facts: {
      permissions: Object.fromEntries(
        [...permissions].map(([set, entries]) => [
          set,
          entries.map(
            (element) =>
              `${element.$['android:name']}${isRemoval(element) ? ' (tools:node="remove")' : ''}`,
          ),
        ]),
      ),
      minSdk,
      service,
      windowSoftInputMode,
      fonts,
    },
  };
}

export function formatReport({ problems, facts }) {
  const lines = [`minSdkVersion: ${facts.minSdk ?? 'yok'}`];
  for (const [set, names] of Object.entries(facts.permissions)) {
    lines.push(`Izinler (${set}):`, ...names.map((name) => `  ${name}`));
  }
  lines.push(
    facts.service
      ? `Ses servisi: ${facts.service['android:name']} (type=${facts.service['android:foregroundServiceType']}, exported=${facts.service['android:exported']})`
      : 'Ses servisi: yok',
    `windowSoftInputMode: ${facts.windowSoftInputMode ?? 'yok'}`,
    `Yazi tipleri: ${facts.fonts.found}/${facts.fonts.expected}`,
  );
  lines.push(
    problems.length === 0
      ? 'Prebuild denetimi temiz.'
      : `Prebuild denetimi basarisiz:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`,
  );
  return lines.join('\n');
}

if (isMain(import.meta.url)) {
  await runCli(async (args) => {
    if (args.length > 1) throw new UsageError('Kullanim: node scripts/check-prebuild.mjs [klasor]');
    const projectDir = args[0] ? resolveInRepo(args[0]) : resolve(SNAPSHOT_DIR, 'apps', 'mobile');
    const result = await checkPrebuild(projectDir);
    console.log(formatReport(result));
    if (result.problems.length > 0) process.exitCode = 1;
  });
}
