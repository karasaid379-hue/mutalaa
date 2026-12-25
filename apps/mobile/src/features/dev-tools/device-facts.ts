// What the drawing test says about the phone. It is only drawn; nothing sends or stores it.
import { isDevice, manufacturer, modelName, osVersion } from 'expo-device';
import { Platform } from 'react-native';

import { texts } from './texts';

/** Android 15: the first version that clips. */
const FIRST_AFFECTED_API = 35;

/** Null on iOS. */
export const apiLevel = (): number | null =>
  Platform.OS === 'android' ? Number(Platform.Version) : null;

/** İ-33 needs a real phone with Android 15 or later. */
export function canProve(): boolean {
  return isDevice && (apiLevel() ?? 0) >= FIRST_AFFECTED_API;
}

/** Label and value of every line. */
export function deviceFacts(window: {
  width: number;
  height: number;
  fontScale: number;
}): readonly (readonly [string, string])[] {
  const t = texts.cizim;
  const model = [manufacturer, modelName].filter(Boolean).join(' ');
  return [
    [t.model, model || t.bilinmiyor],
    [t.tur, isDevice ? t.gercek : t.oykunucu],
    [t.isletim, `${Platform.OS} ${osVersion ?? '?'}`],
    [t.api, String(apiLevel() ?? '-')],
    [t.ekran, `${Math.round(window.width)} × ${Math.round(window.height)}`],
    [t.yaziOlcegi, String(Math.round(window.fontScale * 100) / 100)],
  ];
}
