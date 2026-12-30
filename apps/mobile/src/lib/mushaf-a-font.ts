// The font of Mushaf A (K-59 item 2). It is not one of the embedded fonts (fonts.ts): only this drawing needs it, so it
// is loaded when a page is asked for. Nothing else may name the font file.
import { isLoaded, loadAsync } from 'expo-font';

export const MUSHAF_A_FAMILY = 'DigitalKhattOldMadina';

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
  await loadAsync({ [MUSHAF_A_FAMILY]: file });
  return MUSHAF_A_FAMILY;
}
