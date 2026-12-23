// The query parameters of the showcase route (A22.5); the screenshot script opens it with them.
import { themes, type ThemeName } from '@mutalaa/ui-tokens/tokens';

export const SIZES = ['varsayilan', '8', '200'] as const;
export const SECTIONS = ['renkler', 'tipografi', 'okuyucu', 'bilesenler', 'motifler'] as const;

export type Size = (typeof SIZES)[number];
export type SectionId = (typeof SECTIONS)[number];
export type RouteParams = Readonly<Record<string, string | string[] | undefined>>;

export interface ShowcaseSettings {
  /** null: the theme of the settings. */
  theme: ThemeName | null;
  size: Size;
  /** null: every section. */
  section: SectionId | null;
  reduceMotion: boolean;
  /** The screenshot script hides them, so that the picture shows the section. */
  controls: boolean;
  /** The frames around the 48 dp targets, as the switch of the controls shows them. */
  targets: boolean;
}

/** A value outside the list, or a repeated parameter, is left out. */
function pick<T extends string>(value: string | string[] | undefined, allowed: readonly T[]) {
  return allowed.find((item) => item === value) ?? null;
}

export function parseParams(params: RouteParams): ShowcaseSettings {
  return {
    theme: pick(params.tema, themes),
    size: pick(params.boyut, SIZES) ?? 'varsayilan',
    section: pick(params.bolum, SECTIONS),
    reduceMotion: params.hareket === 'azalt',
    controls: params.denetim !== 'gizli',
    targets: params.hedefler === 'acik',
  };
}

/** The reading step of a size; "8" is step 8 of the slider. */
export const readingStep = (size: Size): number | undefined => (size === '8' ? 8 : undefined);

/** The system font scale a size stands in for; "200" is 2.0. */
export const simulatedScale = (size: Size): number | null => (size === '200' ? 2 : null);
