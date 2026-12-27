import { loadAsync } from 'expo-font';

import kfgqpcFont from './kfgqpc-font';

export const KFGQPC_FAMILY = 'KfgqpcHafs';

/** Name of the loaded family; null when the bundle does not hold the font, and then nothing is loaded. */
export async function loadKfgqpc(source: number | null = kfgqpcFont): Promise<string | null> {
  if (source === null) return null;
  await loadAsync({ [KFGQPC_FAMILY]: source });
  return KFGQPC_FAMILY;
}
