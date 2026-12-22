// Text styles of the type roles of ui-tokens (Tasarım sistemi 3.2; K-55).
//
// The scale is React Native's: it multiplies sizes by the system font scale itself, so nothing here does. Reading
// roles take the step of the in-app slider on top of that.
import { fontScaleLimit, steps, typography, type TypeRole } from '@mutalaa/ui-tokens/tokens';

import { fontName, type FontFamily } from '../fonts';

/** The logical family names of the tokens, as the families of lib/fonts. */
export const FAMILIES: Record<(typeof typography)[TypeRole]['family'], FontFamily> = {
  literata: 'literata',
  'ibm-plex-sans': 'plexSans',
  amiri: 'amiri',
  'amiri-quran': 'amiriQuran',
};

export interface RoleStyle {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
}

/** Reading roles follow the slider and have no limit on the system scale. */
export function isReadingRole(role: TypeRole): boolean {
  return typography[role].scale !== 'sistem';
}

/** The limit on the system font scale of a role; undefined: no limit. */
export function scaleLimit(role: TypeRole): number | undefined {
  return isReadingRole(role) ? undefined : fontScaleLimit.system;
}

/** `step` is the slider position, 1 to 10; only reading roles read it. */
export function textStyle(role: TypeRole, step: number = steps.varsayilan): RoleStyle {
  const spec = typography[role];
  let size: number;
  if (spec.scale === 'sistem') {
    size = spec.size;
  } else {
    const scale = steps[spec.scale];
    const base = scale[Math.min(Math.max(step, 1), scale.length) - 1]!;
    // A role is either a factor of the step size or has its own size at the default step.
    const factor =
      'turkishFactor' in spec ? spec.turkishFactor : spec.size / scale[steps.varsayilan - 1]!;
    size = Math.max(Math.round(base * factor), 'minSize' in spec ? spec.minSize : 0);
  }
  return {
    fontFamily: fontName(FAMILIES[spec.family], { weight: spec.weight }),
    fontSize: size,
    lineHeight: 'lineHeight' in spec ? spec.lineHeight : Math.round(size * spec.lineRatio),
  };
}

/**
 * Android applies maxFontSizeMultiplier to the font size but not to the line height (TextAttributeProps), so a
 * capped text would get too much space between its lines. This gives the line height to ask for.
 */
export function cappedLineHeight(
  lineHeight: number,
  limit: number | undefined,
  fontScale: number,
  os: string,
): number {
  if (os !== 'android' || limit === undefined || fontScale <= limit) return lineHeight;
  return (lineHeight * limit) / fontScale;
}
