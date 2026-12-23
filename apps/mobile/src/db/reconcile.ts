// Compares device.db with packs/ after the first frame (Depolama yoneticisi 3, items 1 and 2). Item 6, the embedded
// core, is importEmbeddedCore; the items about downloads and audio come with A29.
import { eq } from 'drizzle-orm';
import { Directory } from 'expo-file-system';
import type { DeviceDb } from './device';
import { installedPack } from './device/schema';
import { packFile, packsDir } from './paths';

const childFolders = (directory: Directory): Directory[] =>
  directory.list().filter((entry): entry is Directory => entry instanceof Directory);

export function reconcilePacks(db: DeviceDb): void {
  const rows = db.select().from(installedPack).all();

  for (const row of rows) {
    if (row.state === 'broken') continue;
    const file = packFile(row);
    const problem = !file.exists
      ? 'missing_file'
      : file.size !== row.sizeBytes
        ? 'integrity'
        : null;
    if (problem === null) continue;
    db.update(installedPack)
      .set({ state: 'broken', stateReason: problem })
      .where(eq(installedPack.packId, row.packId))
      .run();
  }

  const recorded = new Set(rows.map((row) => `${row.packId}/${row.version}`));
  for (const pack of childFolders(packsDir())) {
    const versions = childFolders(pack);
    const orphans = versions.filter((version) => !recorded.has(`${pack.name}/${version.name}`));
    for (const orphan of orphans) orphan.delete();
    if (orphans.length === versions.length) pack.delete();
  }
}
