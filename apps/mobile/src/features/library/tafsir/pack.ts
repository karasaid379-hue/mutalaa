// Where the tafsir of Elmalili is for this device (A24.6; Mobil ekranlar 3.1 and 3.2): installed, offered by this
// build, or neither. An installed pack is `active` only after validatePack, and with it isPackVisible; what a build
// offers is the last manifest that was accepted, one for each build type.
import { installedPackRow, type DeviceDb } from '@/db/device';
import { flavor } from '@/lib/env';
import { readLastManifest } from '@/packs/last-manifest';

export const TAFSIR_PACK = 'tefsir-elmalili';

export type TafsirPack =
  | { readonly state: 'kurulu' }
  | { readonly state: 'indirilmedi'; readonly sizeBytes: number }
  /** Not in this build. */
  | { readonly state: 'yok' };

export function tafsirPack(device: DeviceDb): TafsirPack {
  if (installedPackRow(device, TAFSIR_PACK)?.state === 'active') return { state: 'kurulu' };
  const manifest = readLastManifest()?.manifest;
  const offered =
    manifest?.flavor === flavor
      ? manifest.packs.find((pack) => pack.pack_id === TAFSIR_PACK)
      : undefined;
  return offered === undefined
    ? { state: 'yok' }
    : { state: 'indirilmedi', sizeBytes: offered.size_bytes };
}
