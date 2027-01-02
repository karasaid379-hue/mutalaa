// The font of Mushaf A (K-59 item 2). It is not one of the embedded fonts (fonts.ts): only this drawing needs it, so it
// is loaded when a page is asked for. Nothing else may name the font file.
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { isLoaded, loadAsync } from 'expo-font';

import { AppError } from './errors';

export const MUSHAF_A_FAMILY = 'DigitalKhattOldMadina';
/** Size of the file; test/node/fonts.test.mjs compares it with the file itself. */
export const MUSHAF_A_BYTES = 903_040;

let request: Promise<string> | null = null;

/** Already true at the start when only the JavaScript of the app was reloaded. */
export const isMushafAFontLoaded = (): boolean => isLoaded(MUSHAF_A_FAMILY);

/** The name of the family once it can be drawn. Every caller shares one request; after an error the next call asks again. */
export function loadMushafAFont(): Promise<string> {
  request ??= load().catch((error: unknown) => {
    request = null;
    throw error;
  });
  return request;
}

async function load(): Promise<string> {
  // Here and not at the top: a bundle that never draws Mushaf A does not register the file at its start.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const file = require('../../assets/fonts/loaded/DigitalKhattOldMadina-VF.ttf') as number;
  // expo-asset compares a copy from before with the digest of the file and copies it again when they differ, but it
  // takes a new copy as it is. The platform would draw the page with another font from an empty or a cut one.
  const asset = await Asset.fromModule(file).downloadAsync();
  if (asset.localUri === null || new File(asset.localUri).size !== MUSHAF_A_BYTES)
    throw new AppError('unknown', { cause: 'yazi tipi eksik' });
  await loadAsync({ [MUSHAF_A_FAMILY]: asset });
  return MUSHAF_A_FAMILY;
}
