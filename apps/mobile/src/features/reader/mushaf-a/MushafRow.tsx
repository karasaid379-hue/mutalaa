// One ayah row of Mushaf A (K-59 item 7). Every word and every end mark is a Text of its own, so that its place can be
// measured. The items come in reading order and only this row turns them from right to left: `direction` is fixed, so
// that a phone in Arabic draws the same.
//
// A screen reader must not find this layer: the page hides it.
import { startsGroup, type DrawnRow, type RowItem } from '@mutalaa/reader-core';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useThemeTokens } from '@/lib/theme';

/** An item with the text that is drawn (`drawnWords`, `drawnMark`), which is not always the canonical one. */
export interface RowText extends RowItem {
  readonly text: string;
}

export interface MushafRowProps {
  items: readonly RowText[];
  drawn: DrawnRow;
  /** Width of the column in dp. */
  width: number;
  height: number;
  /** From `loadMushafAFont`. */
  fontFamily: string;
  /** Left edge from the left end of the column, and width. */
  onItemLayout?: (index: number, x: number, width: number) => void;
  /**
   * Width of the text itself. The box of `onItemLayout` is rounded up to whole pixels, which adds up over a row. Only for
   * measuring: the platform lays every text out once more for it. Infinity for a text that broke into two lines.
   */
  onItemAdvance?: (index: number, advance: number) => void;
}

export const MushafRow = memo(function MushafRow({
  items,
  drawn,
  width,
  height,
  fontFamily,
  onItemLayout,
  onItemAdvance,
}: MushafRowProps) {
  const { metin: color } = useThemeTokens();
  const { fontSize, gap, spread } = drawn;
  const text = { color, fontFamily, fontSize, lineHeight: height };
  // An automatic margin at the right of an item takes its share of what is left of the column.
  const pushed = [text, styles.pushed];
  const pushes = (index: number) =>
    index > 0 && (spread === 'oge' || (spread === 'obek' && startsGroup(items, index)));
  return (
    <View
      style={[
        styles.row,
        { width, height, columnGap: gap, justifyContent: spread === 'orta' ? 'center' : undefined },
      ]}
    >
      {items.map((item, index) => (
        <Text
          key={`${item.kind}-${item.anchor}`}
          testID={`${item.kind === 'kelime' ? 'kelime' : 'ayet-sonu'}-${item.anchor}`}
          // As in QuranText: Android 15 clips a selectable text and one that hides its overflow.
          selectable={false}
          allowFontScaling={false}
          style={[styles.item, pushes(index) ? pushed : text]}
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
});
