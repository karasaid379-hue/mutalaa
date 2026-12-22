// The real modules behind the checks. Each one is required inside its loader: a missing native part then fails one
// row of the developer screen, not the whole screen.
/* eslint-disable @typescript-eslint/no-require-imports */
import { kv, kvDurumu } from '@/lib/kv';
import { KV_KEYS } from '@/lib/kv-keys';

import {
  checkKv,
  checkModule,
  checkSqlite,
  checkUpdates,
  type CheckResult,
  type UpdatesValues,
} from './native-checks';

export type ModuleCheck = 'mmkv' | 'sqlite' | 'audio' | 'truesheet' | 'updates';

export async function runModuleChecks(
  emptyText: string,
): Promise<Record<ModuleCheck, CheckResult>> {
  return {
    mmkv: checkKv(kv, kvDurumu, KV_KEYS.developerCheck),
    sqlite: await checkSqlite(() => {
      const sqlite = require('expo-sqlite') as typeof import('expo-sqlite');
      return sqlite.openDatabaseAsync(':memory:');
    }),
    audio: checkModule(() => require('expo-audio'), 'createAudioPlayer'),
    truesheet: checkModule(() => require('@lodev09/react-native-true-sheet'), 'TrueSheet'),
    updates: checkUpdates(() => require('expo-updates') as UpdatesValues, emptyText),
  };
}
