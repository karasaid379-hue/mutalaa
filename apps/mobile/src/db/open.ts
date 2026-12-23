// Opening order of the data layer (Mobil mimari 6.2): migrations, embedded core, content connection.
import { nativeApplicationVersion } from 'expo-application';
import { flavor } from '@/lib/env';
import { ContentDb } from './content';
import { embeddedCoreInfo, embeddedCoreModule } from './core-asset';
import { openDeviceDb, type DeviceDb } from './device';
import { importEmbeddedCore } from './embedded-core';
import { PackConnections } from './packs';
import { openUserDb, type UserDb } from './user';

export interface Databases {
  user: UserDb;
  device: DeviceDb;
  content: ContentDb;
  packs: PackConnections;
}

export async function openDatabases(): Promise<Databases> {
  const user = await openUserDb();
  let device: DeviceDb | undefined;
  try {
    device = await openDeviceDb();
    const coreVersion = await importEmbeddedCore(
      device,
      { info: embeddedCoreInfo, module: embeddedCoreModule },
      // The native version: an over-the-air update changes the JavaScript, not the SQLite build below it.
      { flavor, version: nativeApplicationVersion ?? '0.0.0' },
    );
    return {
      user,
      device,
      content: await ContentDb.open(coreVersion),
      packs: new PackConnections(),
    };
  } catch (error) {
    // "Retry" on the error screen opens everything again.
    device?.$client.closeSync();
    user.$client.closeSync();
    throw error;
  }
}
