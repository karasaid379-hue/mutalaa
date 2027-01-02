// One ayah row of Mushaf A (K-59 item 7). Every word and every end mark is a Text of its own, so that its place can be
// measured. The items come in reading order and only this row turns them from right to left: `direction` is fixed, so
// that a phone in Arabic draws the same.
//
// A screen reader must not find this layer: the page hides it.
import {
  drawnRow,
  rowLayout,
  startsGroup,
  type AyahLine,
  type DrawnItem,
  type DrawnRow,
  type ItemBox,
  type PageSize,
} from '@mutalaa/reader-core';
import { memo, useImperativeHandle, useRef, type ComponentRef, type Ref } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { useThemeTokens } from '@/lib/theme';

/** The font size and the spaces of a row in a page of this size. */
export function sizeRow(line: AyahLine, items: readonly DrawnItem[], size: PageSize): DrawnRow {
  const { widthMilli, centered } = line;
  const groups = items.filter((_, i) => startsGroup(items, i)).length;
  const layout = rowLayout({ widthMilli, items: items.length, groups, centered });
  return drawnRow(layout, centered, size);
}

/** How an item is marked, one letter for each: a string, so that a row with the same marks is not drawn again. */
export const LOOK = { none: '-', picked: 's', active: 'a' } as const;

export interface RowHandle {
  /**
   * The places of the items from the left end of the row, in reading order. They are asked for when a finger needs them
   * and read from the layout that is on the screen, so they are never those of an older size. null: not laid out yet.
   */
  boxes: () => readonly ItemBox[] | null;
}

export interface MushafRowProps {
  ref?: Ref<RowHandle>;
  items: readonly DrawnItem[];
  drawn: DrawnRow;
  /** Width of the column in dp. */
  width: number;
  height: number;
  /** From `loadMushafAFont`. */
  fontFamily: string;
  /** A LOOK for each item; left out: none is marked. */
  looks?: string;
  /** Only the grounds of the marked items: they lie below every row, or they would cover what the row above hangs down. */
  ground?: boolean;
  /** Left edge from the left end of the column, and width. Only for measuring: an event for each word costs time. */
  onItemLayout?: (index: number, x: number, width: number) => void;
  /**
   * Width of the text itself. The box of `onItemLayout` is rounded up to whole pixels, which adds up over a row. Only for
   * measuring: the platform lays every text out once more for it. Infinity for a text that broke into two lines.
   */
  onItemAdvance?: (index: number, advance: number) => void;
}

export const MushafRow = memo(function MushafRow({
  ref,
  items,
  drawn,
  width,
  height,
  fontFamily,
  looks,
  ground = false,
  onItemLayout,
  onItemAdvance,
}: MushafRowProps) {
  const tokens = useThemeTokens();
  const row = useRef<ComponentRef<typeof View>>(null);
  const texts = useRef<(ComponentRef<typeof Text> | null)[]>([]);
  useImperativeHandle(
    ref,
    () => ({
      boxes: () => {
        const from = row.current;
        const boxes: ItemBox[] = [];
        if (from === null) return null;
        // measureLayout answers at once, and leaves the transform of the page out.
        items.forEach((item, index) =>
          texts.current[index]?.measureLayout(from, (x, _y, itemWidth) => {
            boxes.push({ item, x, width: itemWidth });
          }),
        );
        return boxes.length === items.length ? boxes : null;
      },
    }),
    [items],
  );

  const { fontSize, gap, spread } = drawn;
  const text = {
    color: ground ? 'transparent' : tokens.metin,
    fontFamily,
    fontSize,
    lineHeight: height,
  };
  // An automatic margin at the right of an item takes its share of what is left of the column.
  const pushed = [text, styles.pushed];
  const pushes = (index: number) =>
    index > 0 && (spread === 'oge' || (spread === 'obek' && startsGroup(items, index)));
  /** As in Mod C: the line under the text says it without the colour. */
  const lookOf = (index: number, mark: boolean): TextStyle | undefined => {
    const look = looks?.[index];
    if (look === undefined || look === LOOK.none) return undefined;
    if (ground) return { backgroundColor: look === LOOK.picked ? tokens.secim : tokens.sesAyet };
    return look === LOOK.picked || mark ? styles.underlined : undefined;
  };
  return (
    <View
      ref={row}
      style={[
        styles.row,
        { width, height, columnGap: gap, justifyContent: spread === 'orta' ? 'center' : undefined },
      ]}
    >
      {items.map((item, index) => (
        <Text
          key={`${item.kind}-${item.anchor}`}
          ref={(node) => {
            texts.current[index] = node;
          }}
          testID={`${ground ? 'zemin-' : ''}${item.kind === 'kelime' ? 'kelime' : 'ayet-sonu'}-${item.anchor}`}
          // As in QuranText: Android 15 clips a selectable text and one that hides its overflow.
          selectable={false}
          allowFontScaling={false}
          style={[
            styles.item,
            pushes(index) ? pushed : text,
            lookOf(index, item.kind === 'isaret'),
          ]}
          onLayout={
            onItemLayout &&
            (({ nativeEvent: { layout } }) => onItemLayout(index, layout.x, layout.width))
          }
          onTextLayout={
            onItemAdvance &&
            (({ nativeEvent: { lines } }) =>
              onItemAdvance(index, lines.length === 1 ? lines[0]!.width : Infinity))
          }
        >
          {item.text}
        </Text>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { direction: 'ltr', flexDirection: 'row-reverse', overflow: 'visible' },
  item: { writingDirection: 'rtl', overflow: 'visible' },
  pushed: { marginRight: 'auto' },
  underlined: { textDecorationLine: 'underline' },
});
