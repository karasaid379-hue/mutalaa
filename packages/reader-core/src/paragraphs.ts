// The paragraphs that a pane of the reader draws, in reading order: what the reading position is measured on (K-57
// items 6 and 8). A pane of Mod C draws pages, one of the meal draws the translation, and the ayah by ayah form draws
// both, one after the other.
import { createOffsetMap } from '@mutalaa/anchors';
import type { MealResult } from './meal.js';
import type { FlowPart, PageBlock, TextPart } from './page-model.js';

/** The text that a ratio belongs to. */
export type ReadingView = 'mushaf-c' | 'meal';

export interface Paragraph {
  /** Key of its measure (BoxOf). */
  readonly key: string;
  readonly view: ReadingView;
  /** The place when the lines are not known, and the ayah of a row that draws no canonical text. */
  readonly ayah: string;
  readonly parts: readonly FlowPart[];
  /** Canonical text of the paragraph that it does not draw: the space behind the besmele. */
  readonly hidden?: readonly TextPart[];
  /** Key of the box that opens the paragraph (its label): the start of the paragraph is shown from there. */
  readonly lead?: string;
}

/** The paragraphs of the blocks that draw canonical text. */
export function pageParagraphs(blocks: readonly PageBlock[], lead?: string): Paragraph[] {
  const opened = lead === undefined ? {} : { lead };
  return blocks.flatMap((block): Paragraph[] => {
    if (block.kind === 'besmele') {
      const { key, text, space } = block;
      return [
        { key, view: 'mushaf-c', ayah: text.ayah, parts: [text], hidden: [space], ...opened },
      ];
    }
    if (block.kind === 'akis') {
      const { key, parts } = block;
      return [{ key, view: 'mushaf-c', ayah: parts[0]!.ayah, parts, ...opened }];
    }
    return [];
  });
}

/** Key of the measure of the meal of an ayah. */
export const mealKey = (ayah: string): string => `meal-${ayah}`;

/**
 * The meal of one ayah (`ayah` is its anchor, `q:2:255`). A merged paragraph is that of the ayah that carries it; a
 * link to it, and an ayah without a meal, draw no text and stand for their own ayah.
 */
export function mealParagraph(ayah: string, result: MealResult, lead?: string): Paragraph {
  const text = result.state === 'normal' || result.state === 'birlesik' ? result.text : '';
  const parts: TextPart[] =
    text === ''
      ? []
      : [
          {
            kind: 'metin',
            text,
            ayah,
            start: 0,
            end: createOffsetMap(text).length,
            word: null,
          },
        ];
  return {
    key: mealKey(ayah),
    view: 'meal',
    ayah,
    parts,
    ...(lead === undefined ? {} : { lead }),
  };
}
