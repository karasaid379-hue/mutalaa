// The Publisher writes min_app_version into every pack; an app older than it rejects the pack (K-56 item 12).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { compareVersions } from '../../src/packs/version.ts';
import { mobileDir, repoRoot } from '../../scripts/lib/repo.mjs';

test('the Publisher does not ask for a newer app than the one of this repository', () => {
  const app = /^ {2}version: '([0-9.]+)',$/m.exec(
    readFileSync(resolve(mobileDir, 'app.config.ts'), 'utf8'),
  );
  const settings = readFileSync(
    resolve(repoRoot, 'server/Mutalaa.Publisher/appsettings.json'),
    'utf8',
  );
  const { MinAppVersion } = JSON.parse(settings).Publisher;
  assert.ok(app, 'app.config.ts has no version line');
  assert.ok(compareVersions(MinAppVersion, app[1]) <= 0, MinAppVersion + ' > ' + app[1]);
});
