// Font names by family, weight and style (A21.4).
//
// The font files in assets/fonts are embedded by the expo-font config plugin (app.config.ts). A file is named
// after the PostScript name of the font, so Android (family name = file name) and iOS (family name = name inside
// the file) use the same string and no platform-specific mapping is needed. A custom font is selected by this
// name alone: never set `fontWeight` or `fontStyle` next to it, the system would synthesize a second weight.
//
// This file must stay free of imports: test/node/fonts.test.mjs compiles it on its own and reads FONT_NAMES.

export type FontFamily =
  'literata' | 'plexSans' | 'amiriQuran' | 'amiri' | 'notoNaskhArabic' | 'scheherazadeNew';

export type FontWeight = 400 | 500 | 600 | 700;

interface FontFace {
  weight: FontWeight;
  italic: boolean;
  /** PostScript name = file name without .ttf. */
  name: string;
}

// IBM Plex Sans: three PostScript names differ from the file names of the source (Regular, Medium, SemiBold).
const FACES = {
  literata: [
    { weight: 400, italic: false, name: 'Literata-Regular' },
    { weight: 400, italic: true, name: 'Literata-Italic' },
    { weight: 500, italic: false, name: 'Literata-Medium' },
    { weight: 600, italic: false, name: 'Literata-SemiBold' },
    { weight: 700, italic: false, name: 'Literata-Bold' },
    { weight: 700, italic: true, name: 'Literata-BoldItalic' },
  ],
  plexSans: [
    { weight: 400, italic: false, name: 'IBMPlexSans' },
    { weight: 400, italic: true, name: 'IBMPlexSans-Italic' },
    { weight: 500, italic: false, name: 'IBMPlexSans-Medm' },
    { weight: 600, italic: false, name: 'IBMPlexSans-SmBld' },
    { weight: 700, italic: false, name: 'IBMPlexSans-Bold' },
    { weight: 700, italic: true, name: 'IBMPlexSans-BoldItalic' },
  ],
  amiriQuran: [{ weight: 400, italic: false, name: 'AmiriQuran-Regular' }],
  amiri: [
    { weight: 400, italic: false, name: 'Amiri-Regular' },
    { weight: 700, italic: false, name: 'Amiri-Bold' },
  ],
  notoNaskhArabic: [
    { weight: 400, italic: false, name: 'NotoNaskhArabic-Regular' },
    { weight: 500, italic: false, name: 'NotoNaskhArabic-Medium' },
    { weight: 600, italic: false, name: 'NotoNaskhArabic-SemiBold' },
    { weight: 700, italic: false, name: 'NotoNaskhArabic-Bold' },
  ],
  scheherazadeNew: [
    { weight: 400, italic: false, name: 'ScheherazadeNew-Regular' },
    { weight: 500, italic: false, name: 'ScheherazadeNew-Medium' },
    { weight: 600, italic: false, name: 'ScheherazadeNew-SemiBold' },
    { weight: 700, italic: false, name: 'ScheherazadeNew-Bold' },
  ],
} as const satisfies Record<FontFamily, readonly FontFace[]>;

/** The faces of every family. */
export const FONT_FACES: Record<FontFamily, readonly FontFace[]> = FACES;

/** Every embedded font name; each one is a file in assets/fonts and an entry of the expo-font list. */
export const FONT_NAMES: readonly string[] = Object.values(FACES).flatMap((faces) =>
  faces.map((face) => face.name),
);

export interface FontOptions {
  weight?: FontWeight;
  italic?: boolean;
}

/**
 * Font name for a family, weight and style. A family that lacks the exact face gets the nearest one: the
 * upright face when it has no italic (Arabic families have none), then the nearest weight (the lighter one on a tie).
 */
export function fontName(
  family: FontFamily,
  { weight = 400, italic = false }: FontOptions = {},
): string {
  const faces: readonly FontFace[] = FACES[family];
  const sameStyle = faces.filter((face) => face.italic === italic);
  const candidates = sameStyle.length > 0 ? sameStyle : faces.filter((face) => !face.italic);
  let best: FontFace | undefined;
  for (const face of candidates) {
    if (best === undefined || Math.abs(face.weight - weight) < Math.abs(best.weight - weight)) {
      best = face;
    }
  }
  if (best === undefined) {
    throw new Error(`Yazi tipi ailesinde yuz yok: ${family}`);
  }
  return best.name;
}

/**
 * Style object for a text element. It carries only `fontFamily`: the weight and the slant are part of the face,
 * so `fontWeight` and `fontStyle` stay unset.
 */
export function fontStyle(family: FontFamily, options?: FontOptions): { fontFamily: string } {
  return { fontFamily: fontName(family, options) };
}
