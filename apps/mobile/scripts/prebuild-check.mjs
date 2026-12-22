// The whole local prebuild check (A21.7), no EAS account and no build quota needed:
//
//   pnpm --filter @mutalaa/mobile run prebuild:check
//
// 1. copy the working tree to .tmp/a21/prebuild-src (prebuild-snapshot.mjs),
// 2. `pnpm install --frozen-lockfile` in the copy,
// 3. `expo prebuild --platform android --no-install --clean` in the copy, APP_FLAVOR=dev and CI=1,
// 4. check the generated android/ folder (check-prebuild.mjs),
// 5. delete the copy. No android/ folder is created in apps/mobile.
//
// Child processes start without a shell (lib/spawn-bin.mjs). Exit code: 0 passed, 1 failed, 2 setup error.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkPrebuild, formatReport } from './check-prebuild.mjs';
import { CheckError, isMain, mobileDir, runCli } from './lib/repo.mjs';
import { resolvePnpmEntry, runBin } from './lib/spawn-bin.mjs';
import { SNAPSHOT_DIR, createSnapshot, removeSnapshot } from './prebuild-snapshot.mjs';

async function run(title, tool, args, projectDir) {
  console.log(`\n[prebuild:check] ${title}`);
  const { code } = await runBin(tool, args, {
    flavor: 'dev',
    projectDir,
    // No .env file is in the copy; the Expo CLI must not look for one either.
    baseEnv: { ...process.env, EXPO_NO_DOTENV: '1' },
  });
  if (code !== 0) throw new CheckError(`${title} basarisiz (cikis kodu ${code}).`);
}

export async function prebuildCheck() {
  // Fails before anything is copied when the script does not run under pnpm.
  resolvePnpmEntry();
  const realAndroid = resolve(mobileDir, 'android');
  const hadAndroid = existsSync(realAndroid);
  const appDir = resolve(SNAPSHOT_DIR, 'apps', 'mobile');

  try {
    console.log('[prebuild:check] calisma agacinin kopyasi');
    const { total, mobile } = createSnapshot();
    console.log(`${total} dosya kopyalandi (apps/mobile: ${mobile}); SHA-256 degerleri ayni.`);

    await run('pnpm install', 'pnpm', ['install', '--frozen-lockfile'], SNAPSHOT_DIR);
    await run(
      'expo prebuild',
      'expo',
      ['prebuild', '--platform', 'android', '--no-install', '--clean'],
      appDir,
    );

    console.log('\n[prebuild:check] android/ denetimi');
    const result = await checkPrebuild(appDir);
    console.log(formatReport(result));
    if (result.problems.length > 0) throw new CheckError('Prebuild denetimi basarisiz.');
  } finally {
    removeSnapshot();
    console.log(`\n[prebuild:check] kopya silindi: ${SNAPSHOT_DIR}`);
  }

  if (!hadAndroid && existsSync(realAndroid)) {
    throw new CheckError(`Calisma agacinda android/ olustu: ${realAndroid}`);
  }
}

if (isMain(import.meta.url)) {
  await runCli(() => prebuildCheck());
}
